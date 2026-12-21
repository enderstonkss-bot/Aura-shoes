import fs from "node:fs/promises";

const token = process.env.NOTION_TOKEN;
const targetId = process.env.NOTION_DATABASE_ID;

if (!token || !targetId) {
  throw new Error("Faltan NOTION_TOKEN o NOTION_DATABASE_ID");
}

const headers = {
  Authorization: `Bearer ${token}`,
  "Notion-Version": "2022-06-28",
  "Content-Type": "application/json",
};

async function resolverDatabaseId(id) {
  const queryRes = await fetch(`https://api.notion.com/v1/databases/${id}/query`, {
    method: "POST",
    headers,
    body: JSON.stringify({ page_size: 1 }),
  });

  if (queryRes.ok) return id;

  const blocksRes = await fetch(`https://api.notion.com/v1/blocks/${id}/children?page_size=100`, {
    method: "GET",
    headers,
  });

  if (!blocksRes.ok) {
    throw new Error(`Error Notion API (blocks): ${blocksRes.status} ${await blocksRes.text()}`);
  }

  const { results: blocks } = await blocksRes.json();
  const dbBlock = blocks.find((b) => b.type === "child_database");

  if (!dbBlock) {
    throw new Error(
      `No se encontró ninguna base de datos dentro de la página ${id}. Comparte la tabla con la integración.`
    );
  }

  return dbBlock.id;
}

const databaseId = await resolverDatabaseId(targetId);

const res = await fetch(`https://api.notion.com/v1/databases/${databaseId}/query`, {
  method: "POST",
  headers,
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
