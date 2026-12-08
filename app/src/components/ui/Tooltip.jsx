/** biome-ignore-all lint/a11y/noStaticElementInteractions: <explanation> */
/** biome-ignore-all lint/a11y/useKeyWithClickEvents: <explanation> */
import { Index } from "solid-js";

export function Tooltip(props) {
  const sections = () => (Array.isArray(props.content) ? props.content : [props.content]);
  const hasButtons = () => sections().some((section) => section?.onClick);

  return (
    <span
      class={`tip-content ${props.class ?? ""}`}
      style={props.gap ? { gap: props.gap } : undefined}
      onClick={hasButtons() ? (e) => e.stopPropagation() : undefined}
    >
      <Index each={sections()}>
        {(section) => (
          <span
            class={`tip-section ${section()?.onClick ? "cursor-pointer" : ""}`}
            onClick={(e) => section()?.onClick?.(e)}
          >
            {section()?.onClick ? section().content : section()}
          </span>
        )}
      </Index>
    </span>
  );
}
