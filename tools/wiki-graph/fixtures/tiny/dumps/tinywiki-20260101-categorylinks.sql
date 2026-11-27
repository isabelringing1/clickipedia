CREATE TABLE `categorylinks` (
  `cl_from` int(8) unsigned NOT NULL,
  `cl_to` varbinary(255) NOT NULL,
  `cl_sortkey` varbinary(230) NOT NULL DEFAULT '',
  `cl_timestamp` timestamp NOT NULL DEFAULT current_timestamp(),
  `cl_sortkey_prefix` varbinary(255) NOT NULL DEFAULT '',
  `cl_collation` varbinary(32) NOT NULL DEFAULT '',
  `cl_type` enum('page','subcat','file') NOT NULL DEFAULT 'page',
  PRIMARY KEY (`cl_from`,`cl_to`)
) ENGINE=InnoDB DEFAULT CHARSET=binary;
INSERT INTO `categorylinks` VALUES
(1,'Wikipedia_maintenance','','2026-01-01 00:00:00','','uppercase','page'),
(2,'Browser_games','','2026-01-01 00:00:00','','uppercase','page'),
(7,'Software','','2026-01-01 00:00:00','','uppercase','page'),
(19,'Computing','','2026-01-01 00:00:00','','uppercase','page'),
(25,'Browser_games','','2026-01-01 00:00:00','','uppercase','subcat'),
(26,'Video_games','','2026-01-01 00:00:00','','uppercase','subcat'),
(27,'Wikipedia_education_articles','','2026-01-01 00:00:00','','uppercase','subcat');
