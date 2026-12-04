import { redirect } from "next/navigation";

export default async function MeasuresPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = new URLSearchParams({ tab: "medidas" });
  const params = await searchParams;
  for (const key of ["q", "cat", "sector", "norm", "acceso", "free"]) {
    const value = params[key];
    const first = Array.isArray(value) ? value[0] : value;
    if (first) query.set(key, first);
  }
  redirect("/normativa?" + query);
}
