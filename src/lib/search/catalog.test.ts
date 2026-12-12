import { it, expect } from "vitest";
import { searchCatalog } from "./catalog";
import { RNE_CARDS } from "@/data/seed-rne";
import type { LocalDocument, Project } from "@/lib/offline/db";
it("encuentra herramientas y medidas sin tildes", () => {
  expect(
    searchCatalog("pintura", RNE_CARDS, [], []).some((e) => e.href.includes("materiales")),
  ).toBe(true);
  expect(
    searchCatalog("closet", RNE_CARDS, [], []).some((e) =>
      e.href.startsWith("/normativa?tab=medidas&q="),
    ),
  ).toBe(true);
  expect(searchCatalog("", RNE_CARDS, [], [])).toEqual([]);
});
it("encuentra las calculadoras y medidas normativas por sus términos", () => {
  expect(searchCatalog("posta urgencias", RNE_CARDS, [], []).map(({ id }) => id)).toContain(
    "c:salud-nts113",
  );
  expect(
    searchCatalog("municipalidad aparatos sanitarios", RNE_CARDS, [], []).map(({ id }) => id),
  ).toContain("c:comunales-a090");
  expect(searchCatalog("colegio ept secundaria", RNE_CARDS, [], []).map(({ id }) => id)).toContain(
    "c:educacion",
  );
  expect(searchCatalog("MINEDU 208 losa", RNE_CARDS, [], []).map(({ id }) => id)).toContain(
    "m:minedu208-losa-i",
  );
  expect(searchCatalog("a.090 art. 11 lectura", RNE_CARDS, [], []).map(({ id }) => id)).toContain(
    "m:a090-sala-lectura",
  );
});
it("abre la norma de la Biblioteca por código o título", () => {
  expect(searchCatalog("a020", RNE_CARDS, [], [])[0]).toMatchObject({
    id: "n:A.020",
    href: "/normativa?vista=biblioteca&norm=A.020",
  });
  expect(searchCatalog("recreacion y deportes", RNE_CARDS, [], [])).toContainEqual(
    expect.objectContaining({ id: "n:A.100" }),
  );
});

it.each(["unidades hunter", "cisterna tanque elevado", "caida de tension", "maxima demanda"])(
  "encuentra la calculadora de instalaciones al buscar %s",
  (query) => {
    expect(searchCatalog(query, RNE_CARDS, [], [])).toContainEqual(
      expect.objectContaining({ href: "/calculadoras?tab=instalaciones" }),
    );
  },
);

it.each(["cortante basal", "amplificacion sismica", "factor de zona"])(
  "encuentra la calculadora sismorresistente al buscar %s",
  (query) => {
    expect(searchCatalog(query, RNE_CARDS, [], [])).toContainEqual(
      expect.objectContaining({ href: "/calculadoras?tab=sismico" }),
    );
  },
);

it.each(["bolsas de cemento", "ladrillo pandereta", "varillas de fierro", "pedido de obra"])(
  "encuentra la calculadora de dosificación al buscar %s",
  (query) => {
    expect(searchCatalog(query, RNE_CARDS, [], [])).toContainEqual(
      expect.objectContaining({ href: "/calculadoras?tab=dosificacion" }),
    );
  },
);

it("encuentra clientes por nombre o documento y abre la agenda filtrada", () => {
  const clients = [{ id: "cliente-1", name: "Lucía Ríos", document: "01234567" }];
  for (const query of ["lucia rios", "01234567"]) {
    expect(searchCatalog(query, [], [], [], [], clients)[0]).toMatchObject({
      title: "Lucía Ríos",
      kind: "Cliente",
      href: "/estudio?cliente=Luc%C3%ADa%20R%C3%ADos%2001234567#clientes",
    });
  }
});

it("busca documentos locales por nombre y los abre en la Biblioteca", () => {
  expect(
    searchCatalog(
      "parametros del lote",
      [],
      [],
      [],
      [{ id: "a/b", name: "Parámetros del lote.pdf" }],
    )[0],
  ).toMatchObject({
    kind: "Documento local",
    href: "/normativa?vista=biblioteca&documento=a%2Fb",
  });
});

it("encuentra los documentos de un proyecto por nombre y abre su expediente", () => {
  const project: Project = {
    id: "obra/1",
    name: "Obra Norte",
    location: "Lima",
    typology: "vivienda",
    client: "",
    builtArea: null,
    status: "activo",
    updatedAt: "",
    syncState: "local",
  };
  const document = {
    id: "doc/2",
    name: "Parámetros del predio.pdf",
    scope: "project",
    projectId: project.id,
  } satisfies Partial<LocalDocument>;
  expect(searchCatalog("parametros del predio", [], [project], [], [document])).toEqual([
    expect.objectContaining({
      href: "/metrados?project=obra%2F1&tab=expediente&documento=doc%2F2",
    }),
  ]);
  expect(searchCatalog("parametros del predio", [], [], [], [document])).toEqual([]);
});

it("busca proyectos locales sin confundir identificadores", () => {
  const result = searchCatalog(
    "obra norte",
    [],
    [
      {
        id: "a/b",
        name: "Obra Norte",
        location: "Lima",
        typology: "vivienda",
        client: "",
        builtArea: null,
        status: "activo",
        updatedAt: "",
        syncState: "local",
      },
    ],
    [],
  );
  expect(result[0].href).toBe("/metrados?project=a%2Fb");
});

it.each(["acabados y presupuesto", "porcelanato", "losa aligerada"])(
  "encuentra Acabados y presupuesto al buscar %s",
  (query) => {
    expect(searchCatalog(query, RNE_CARDS, [], [])).toContainEqual(
      expect.objectContaining({
        href: "/calculadoras?tab=materiales",
        title: "Acabados y presupuesto",
      }),
    );
  },
);
