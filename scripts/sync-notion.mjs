import fs from "node:fs/promises";

const token = process.env.NOTION_TOKEN;
const databaseId = process.env.NOTION_DATABASE_ID;

if (!token || !databaseId) {
  throw new Error("Faltan NOTION_TOKEN o NOTION_DATABASE_ID");
}

const res = await fetch(`https://api.notion.com/v1/databases/${databaseId}/query`, {
  method: "POST",
  headers: {
    Authorization: `Bearer ${token}`,
    "Notion-Version": "2022-06-28",
    "Content-Type": "application/json",
  },
  body: JSON.stringify({ page_size: 100 }),
});

if (!res.ok) {
  throw new Error(`Error Notion API: ${res.status} ${await res.text()}`);
}

const { results } = await res.json();

const catalogo = results
  .map((page, index) => {
    const p = page.properties ?? {};
    const nombre = p.Nombre?.title?.[0]?.plain_text?.trim() ?? "";
    const estado = p.Estado?.select?.name ?? p.Estado?.status?.name ?? "Disponible";
    if (!nombre || ["agotado", "borrador"].includes(estado.toLowerCase())) {
      return null;
    }

    const tallas = (p.Tallas?.multi_select ?? []).map((t) => t.name);
    const imagen =
      p.ImagenURL?.url ??
      p.Imagen?.files?.[0]?.external?.url ??
      p.Imagen?.files?.[0]?.file?.url ??
      "";

    return {
      id: p.ID?.number ?? index + 1,
      nombre,
      categoria: p.Categoria?.select?.name ?? "Casual",
      precio: Number(p.Precio?.number ?? 0),
      tallas,
      imagen,
      destacado: Boolean(p.Destacado?.checkbox),
    };
  })
  .filter(Boolean);

await fs.writeFile("catalogo.json", JSON.stringify(catalogo, null, 2) + "\n", "utf8");
