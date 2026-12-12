import { Loading as LoadingIcon } from "@/libraries/Icons.jsx";
import { loadingProgress } from "../../stores/progressStore";

// one loading look everywhere: mono percentage (where there is progress) and the spinner
function LoadingContent(props) {
  return (
    <div class="mono flex w-max items-center justify-between gap-2">
      {props.percentage ? `${loadingProgress()}%` : ""}

      <div class="relative">
        <LoadingIcon />
      </div>
    </div>
  );
}

export function LoadingModal() {
  return (
    <div class="flex h-screen w-screen items-center justify-center bg-overlay align-middle">
      <div class="panel-surface p-3">
        <LoadingContent percentage={true} />
      </div>
    </div>
  );
}

export function LoadingTextAndIcon() {
  return <LoadingContent percentage={false} />;
}
