import { createElement, useState } from "react";
import { createPortal } from "react-dom";

// An element whose tooltip hangs just under the mouse and follows it while
// it is over the element. `ignore` is a selector for children that show
// tooltips of their own: over them this one hides. With keyboard focus the
// tooltip sits under the element instead. No `text`, no tooltip.
export default function MouseTooltip({
  as = "div",
  text,
  ignore,
  className,
  children,
  ...props
}) {
  const [at, setAt] = useState(null);
  const track = (event) => {
    if (ignore && event.target.closest(ignore)) {
      setAt(null);
      return;
    }
    setAt({ x: event.clientX, y: event.clientY + 18 });
  };
  const focus = (event) => {
    const rect = event.target.getBoundingClientRect();
    setAt({ x: rect.left + rect.width / 2, y: rect.bottom + 6 });
  };
  const hide = () => setAt(null);
  const tooltip =
    at &&
    text != null &&
    text !== "" &&
    createPortal(
      <span
        className="mouse-tooltip"
        role="tooltip"
        style={{ left: `${at.x}px`, top: `${at.y}px` }}
      >
        {text}
      </span>,
      document.body,
    );
  return createElement(
    as,
    {
      className,
      onMouseEnter: track,
      onMouseMove: track,
      onMouseLeave: hide,
      onFocus: focus,
      onBlur: hide,
      ...props,
    },
    children,
    tooltip,
  );
}
