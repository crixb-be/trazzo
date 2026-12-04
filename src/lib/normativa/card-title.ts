function fold(value: string): string {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("es").trim();
}

export function displayCardTitle(title: string, category: string): string {
  const separator = title.indexOf(":");
  if (separator < 0 || fold(title.slice(0, separator)) !== fold(category)) return title;

  const rest = title.slice(separator + 1).trimStart();
  return rest ? rest.charAt(0).toLocaleUpperCase("es") + rest.slice(1) : title;
}
