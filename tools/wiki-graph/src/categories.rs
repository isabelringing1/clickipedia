//! Offline Wikipedia category ancestry and topic-seed classification.
//!
//! Category links are build inputs only. The browser continues to receive one
//! compact 64-bit mask per article.

use std::collections::{BTreeMap, BTreeSet, HashMap, VecDeque};
use std::io::Read;
use std::path::Path;

use anyhow::{ensure, Context, Result};
use serde::{Deserialize, Serialize};

use crate::pages::NONE;
use crate::sql::{open_dump, Row, SqlDump};
use crate::topics::TopicCatalogFile;
use crate::util::{human_count, Progress};

pub const FORMAT_NAME: &str = "mediawiki-categorylinks-sql-v1";
pub const SEEDS_BYTES: &[u8] = include_bytes!("../topic-seeds.json");

#[derive(Deserialize, Debug, Clone)]
#[serde(rename_all = "camelCase")]
pub struct SeedConfig {
    pub schema_version: u32,
    pub default_max_depth: u32,
    pub default_decay_millionths: u32,
    pub minimum_confidence_millionths: u32,
    pub topics: BTreeMap<String, TopicSeed>,
    #[serde(default)]
    pub title_overrides: BTreeMap<String, Vec<String>>,
    #[serde(default)]
    pub golden_set: Vec<GoldenExample>,
}

#[derive(Deserialize, Debug, Clone)]
#[serde(rename_all = "camelCase")]
pub struct TopicSeed {
    pub roots: Vec<String>,
    #[serde(default)]
    pub excluded: Vec<String>,
    pub max_depth: Option<u32>,
    pub decay_millionths: Option<u32>,
}

#[derive(Deserialize, Debug, Clone)]
#[serde(rename_all = "camelCase")]
pub struct GoldenExample {
    pub title: String,
    pub topics: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CategoryEvidence {
    pub topic_id: String,
    pub confidence_millionths: u32,
    /// Direct article category followed by its parents, ending at the seed.
    pub path: Vec<String>,
}

#[derive(Debug, Default, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CategoryStats {
    pub rows: u64,
    pub categories: u32,
    pub article_links: u64,
    pub category_edges: u64,
    pub ignored_links: u64,
    pub maximum_traversal_depth: u32,
    pub cycles_avoided: u64,
}

#[derive(Clone)]
struct CategoryTopic {
    bit: u32,
    topic_id: String,
    confidence: u32,
    /// Category IDs from this category upward to the seed root.
    path: Vec<u32>,
}

pub struct Classifier {
    names: Vec<String>,
    article_categories: Vec<Vec<u32>>,
    category_topics: Vec<Vec<CategoryTopic>>,
    pub config: SeedConfig,
    pub stats: CategoryStats,
    bits: BTreeMap<String, u32>,
}

fn normalized_category(value: &str) -> String {
    value.trim().replace(' ', "_")
}

/// Categories that describe Wikipedia's maintenance process rather than the
/// subject of an article must never create gameplay topics.
pub fn is_administrative(name: &str) -> bool {
    let lower = name.to_ascii_lowercase().replace('_', " ");
    lower.starts_with("wikipedia ")
        || lower.starts_with("articles ")
        || lower.starts_with("all articles ")
        || lower.starts_with("pages ")
        || lower.starts_with("cs1 ")
        || lower.contains("maintenance")
        || lower.contains("tracking categor")
        || lower.contains("hidden categor")
        || lower.contains("wikidata")
        || lower.ends_with(" stubs")
        || lower.ends_with("-class articles")
        || lower.ends_with("-importance articles")
}

pub fn load_config(catalog: &TopicCatalogFile) -> Result<SeedConfig> {
    let config: SeedConfig =
        serde_json::from_slice(SEEDS_BYTES).context("parsing topic-seeds.json")?;
    ensure!(config.schema_version == 1, "unsupported topic seed schema");
    ensure!(
        config.default_decay_millionths <= 1_000_000
            && config.minimum_confidence_millionths <= 1_000_000,
        "topic seed confidence values exceed one million"
    );
    let catalog_ids: BTreeSet<_> = catalog.topics.iter().map(|topic| topic.id.as_str()).collect();
    let configured_ids: BTreeSet<_> = config.topics.keys().map(String::as_str).collect();
    ensure!(
        configured_ids == catalog_ids,
        "topic-seeds.json must configure every catalog topic exactly once"
    );
    for (id, seed) in &config.topics {
        ensure!(!seed.roots.is_empty(), "topic {id:?} has no category roots");
        ensure!(
            seed.decay_millionths
                .unwrap_or(config.default_decay_millionths)
                <= 1_000_000,
            "topic {id:?} has an invalid confidence decay"
        );
    }
    for topics in config.title_overrides.values() {
        ensure!(
            topics.iter().all(|id| configured_ids.contains(id.as_str())),
            "title override contains an unknown topic"
        );
    }
    Ok(config)
}

fn load_category_pages<R: Read>(
    dump: &mut SqlDump<R>,
    names: &mut Vec<String>,
    ids_by_name: &mut HashMap<String, u32>,
) -> Result<HashMap<u32, u32>> {
    let mut by_page_id = HashMap::new();
    let mut row = Row::new();
    let mut columns = None;
    while dump.next_row(&mut row)? {
        let (c_id, c_ns, c_title, c_redirect) = match columns {
            Some(found) => found,
            None => {
                let found = (
                    dump.column("page_id")?,
                    dump.column("page_namespace")?,
                    dump.column("page_title")?,
                    dump.column("page_is_redirect")?,
                );
                columns = Some(found);
                found
            }
        };
        if row.i64(c_ns)? != 14 || row.u64(c_redirect)? != 0 {
            continue;
        }
        let title = String::from_utf8_lossy(
            row.bytes(c_title)?.context("category page title is NULL")?,
        )
        .into_owned();
        let id = intern_category(names, ids_by_name, &title)?;
        by_page_id.insert(
            u32::try_from(row.u64(c_id)?).context("category page ID exceeds u32")?,
            id,
        );
    }
    Ok(by_page_id)
}

fn load_category_targets(
    path: &Path,
    names: &mut Vec<String>,
    ids_by_name: &mut HashMap<String, u32>,
) -> Result<HashMap<u64, u32>> {
    let mut targets = HashMap::new();
    let mut dump = open_dump(path, "linktarget")?;
    let mut row = Row::new();
    let mut columns = None;
    while dump.next_row(&mut row)? {
        let (c_id, c_ns, c_title) = match columns {
            Some(found) => found,
            None => {
                let found = (
                    dump.column("lt_id")?,
                    dump.column("lt_namespace")?,
                    dump.column("lt_title")?,
                );
                columns = Some(found);
                found
            }
        };
        if row.i64(c_ns)? != 14 {
            continue;
        }
        let title =
            String::from_utf8_lossy(row.bytes(c_title)?.context("lt_title is NULL")?).into_owned();
        let category = intern_category(names, ids_by_name, &title)?;
        targets.insert(row.u64(c_id)?, category);
    }
    Ok(targets)
}

fn intern_category(
    names: &mut Vec<String>,
    ids_by_name: &mut HashMap<String, u32>,
    raw: &str,
) -> Result<u32> {
    let name = normalized_category(raw);
    if let Some(&id) = ids_by_name.get(&name) {
        return Ok(id);
    }
    let id = u32::try_from(names.len()).context("too many categories")?;
    names.push(name.clone());
    ids_by_name.insert(name, id);
    Ok(id)
}

impl Classifier {
    pub fn load(
        page_dump: &Path,
        categorylinks_dump: &Path,
        linktarget_dump: &Path,
        source_by_page_id: &[u32],
        article_count: u32,
        catalog: &TopicCatalogFile,
    ) -> Result<Self> {
        let config = load_config(catalog)?;
        let bits: BTreeMap<_, _> = catalog
            .topics
            .iter()
            .enumerate()
            .map(|(bit, topic)| (topic.id.clone(), bit as u32))
            .collect();
        let mut names = Vec::new();
        let mut ids_by_name = HashMap::new();
        let category_pages = load_category_pages(
            &mut open_dump(page_dump, "page")?,
            &mut names,
            &mut ids_by_name,
        )?;
        // Modern MediaWiki categorylinks rows use cl_target_id. Older dumps
        // and the compact fixture carry cl_to directly.
        let category_targets =
            load_category_targets(linktarget_dump, &mut names, &mut ids_by_name)?;
        let mut article_categories = vec![Vec::new(); article_count as usize];
        let mut children: Vec<Vec<u32>> = vec![Vec::new(); names.len()];
        let mut stats = CategoryStats::default();
        let mut dump = open_dump(categorylinks_dump, "categorylinks")?;
        let mut row = Row::new();
        let mut columns = None;
        let mut progress = Progress::new("categorylinks");
        while dump.next_row(&mut row)? {
            let (c_from, c_to, c_target, c_type) = match columns {
                Some(found) => found,
                None => {
                    let c_to = dump.columns().iter().position(|name| name == "cl_to");
                    let c_target = dump
                        .columns()
                        .iter()
                        .position(|name| name == "cl_target_id");
                    ensure!(
                        c_to.is_some() || c_target.is_some(),
                        "categorylinks has neither cl_to nor cl_target_id"
                    );
                    let found = (
                        dump.column("cl_from")?,
                        c_to,
                        c_target,
                        dump.column("cl_type")?,
                    );
                    columns = Some(found);
                    found
                }
            };
            stats.rows += 1;
            if stats.rows & 0xf_ffff == 0 {
                progress.tick(|| {
                    format!(
                        "{} rows, {} article categories, {} category edges",
                        human_count(stats.rows),
                        human_count(stats.article_links),
                        human_count(stats.category_edges)
                    )
                });
            }
            let from = match u32::try_from(row.u64(c_from)?) {
                Ok(value) => value,
                Err(_) => {
                    stats.ignored_links += 1;
                    continue;
                }
            };
            let parent = if let Some(c_to) = c_to {
                let parent_name =
                    String::from_utf8_lossy(row.bytes(c_to)?.context("cl_to is NULL")?).into_owned();
                if is_administrative(&parent_name) {
                    stats.ignored_links += 1;
                    continue;
                }
                intern_category(&mut names, &mut ids_by_name, &parent_name)?
            } else {
                let target_id = row.u64(c_target.unwrap())?;
                let Some(&parent) = category_targets.get(&target_id) else {
                    stats.ignored_links += 1;
                    continue;
                };
                if is_administrative(&names[parent as usize]) {
                    stats.ignored_links += 1;
                    continue;
                }
                parent
            };
            if children.len() < names.len() {
                children.resize_with(names.len(), Vec::new);
            }
            let link_type = row.bytes(c_type)?.unwrap_or(b"");
            if let Some(&child) = category_pages.get(&from) {
                if link_type == b"subcat" {
                    children[parent as usize].push(child);
                    stats.category_edges += 1;
                } else {
                    stats.ignored_links += 1;
                }
            } else {
                let ordinal = source_by_page_id
                    .get(from as usize)
                    .copied()
                    .unwrap_or(NONE);
                if ordinal != NONE && link_type == b"page" {
                    article_categories[ordinal as usize].push(parent);
                    stats.article_links += 1;
                } else {
                    stats.ignored_links += 1;
                }
            }
        }
        for values in &mut children {
            values.sort_unstable();
            values.dedup();
        }
        for values in &mut article_categories {
            values.sort_unstable();
            values.dedup();
        }
        progress.done(format!("{} rows", human_count(stats.rows)));
        stats.categories = names.len() as u32;

        let mut category_topics = vec![Vec::new(); names.len()];
        for (topic_id, seed) in &config.topics {
            let bit = bits[topic_id];
            let max_depth = seed.max_depth.unwrap_or(config.default_max_depth);
            let decay = seed
                .decay_millionths
                .unwrap_or(config.default_decay_millionths);
            let excluded: BTreeSet<_> =
                seed.excluded.iter().map(|name| normalized_category(name)).collect();
            let mut queue = VecDeque::new();
            let mut best_depth = HashMap::new();
            for root in &seed.roots {
                let normalized = normalized_category(root);
                let Some(&id) = ids_by_name.get(&normalized) else {
                    continue;
                };
                if excluded.contains(&normalized) || is_administrative(&normalized) {
                    continue;
                }
                queue.push_back((id, 0u32, vec![id]));
                best_depth.insert(id, 0u32);
            }
            while let Some((category, depth, path)) = queue.pop_front() {
                stats.maximum_traversal_depth = stats.maximum_traversal_depth.max(depth);
                let confidence = (0..depth).fold(1_000_000u64, |value, _| {
                    value * decay as u64 / 1_000_000
                }) as u32;
                if confidence < config.minimum_confidence_millionths {
                    continue;
                }
                category_topics[category as usize].push(CategoryTopic {
                    bit,
                    topic_id: topic_id.clone(),
                    confidence,
                    path: path.clone(),
                });
                if depth >= max_depth {
                    continue;
                }
                for &child in &children[category as usize] {
                    let child_name = &names[child as usize];
                    if excluded.contains(child_name) || is_administrative(child_name) {
                        continue;
                    }
                    let next_depth = depth + 1;
                    if best_depth.get(&child).is_some_and(|&seen| seen <= next_depth) {
                        stats.cycles_avoided += 1;
                        continue;
                    }
                    best_depth.insert(child, next_depth);
                    let mut child_path = Vec::with_capacity(path.len() + 1);
                    child_path.push(child);
                    child_path.extend_from_slice(&path);
                    queue.push_back((child, next_depth, child_path));
                }
            }
        }

        Ok(Classifier {
            names,
            article_categories,
            category_topics,
            config,
            stats,
            bits,
        })
    }

    pub fn evidence_for(&self, ordinal: u32) -> Vec<CategoryEvidence> {
        let mut best: BTreeMap<u32, &CategoryTopic> = BTreeMap::new();
        for &category in &self.article_categories[ordinal as usize] {
            for evidence in &self.category_topics[category as usize] {
                let replace = best
                    .get(&evidence.bit)
                    .is_none_or(|current| evidence.confidence > current.confidence);
                if replace {
                    best.insert(evidence.bit, evidence);
                }
            }
        }
        best.into_values()
            .map(|evidence| CategoryEvidence {
                topic_id: evidence.topic_id.clone(),
                confidence_millionths: evidence.confidence,
                path: evidence
                    .path
                    .iter()
                    .map(|&id| self.names[id as usize].clone())
                    .collect(),
            })
            .collect()
    }

    pub fn override_mask(&self, title: &str) -> u64 {
        self.config
            .title_overrides
            .get(title)
            .into_iter()
            .flatten()
            .fold(0u64, |mask, id| mask | (1u64 << self.bits[id]))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn maintenance_categories_are_rejected() {
        for name in [
            "Wikipedia_maintenance",
            "Articles_needing_cleanup",
            "Pages_using_deprecated_syntax",
            "Physics_stubs",
            "C-Class_articles",
        ] {
            assert!(is_administrative(name), "{name}");
        }
        assert!(!is_administrative("Universities_and_colleges"));
    }

    #[test]
    fn seed_config_covers_the_catalog() {
        load_config(&crate::topics::catalog().unwrap()).unwrap();
    }
}
