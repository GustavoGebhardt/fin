import { Skeleton } from "@/components/ui/skeleton";

/** Loading UI do grupo autenticado — as páginas são force-dynamic (queries no PG). */
export default function Loading() {
  return (
    <div className="flex flex-col gap-4">
      <div className="space-y-2">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-4 w-96" />
      </div>
      <Skeleton className="h-40 w-full rounded-xl" />
      <Skeleton className="h-64 w-full rounded-xl" />
    </div>
  );
}
