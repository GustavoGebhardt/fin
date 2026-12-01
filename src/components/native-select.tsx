import { ChevronDownIcon } from "lucide-react";

import { cn } from "@/lib/utils";

/**
 * <select> nativo com o visual do shadcn. Mantém a semântica de formulário
 * (FormData/required) que as Server Actions consomem — sem estado no client.
 */
export function NativeSelect({
  className,
  ...props
}: React.ComponentProps<"select">) {
  return (
    <span className="relative inline-flex w-full">
      <select
        data-slot="native-select"
        className={cn(
          "border-input bg-card flex h-9 w-full appearance-none items-center justify-between gap-2 rounded-md border py-2 pr-8 pl-3 text-sm whitespace-nowrap outline-none transition-[color,box-shadow]",
          "focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]",
          "disabled:cursor-not-allowed disabled:opacity-50",
          className,
        )}
        {...props}
      />
      <ChevronDownIcon className="text-muted-foreground pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2" />
    </span>
  );
}
