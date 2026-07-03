import { readFile } from "fs/promises";
import path from "path";
import { parse } from "yaml";
import { requireUser } from "@/lib/auth";
import { Card } from "@/components/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "API docs" };

/**
 * Renders the repo's OpenAPI 3.1 document with the app's own design system —
 * theme-aware and dependency-free, instead of embedding Swagger UI. The spec
 * is small; a $ref resolver for local component references is all we need.
 */

type Spec = {
  info: { title: string; version: string; description?: string };
  servers?: { url: string; variables?: Record<string, { default?: string; description?: string }> }[];
  tags?: { name: string; description?: string }[];
  components?: Record<string, Record<string, unknown>>;
  paths: Record<string, Record<string, Operation>>;
};

type Operation = {
  tags?: string[];
  summary?: string;
  description?: string;
  security?: unknown[];
  "x-required-permission"?: string;
  parameters?: Param[];
  responses?: Record<string, ResponseObj | Ref>;
};

type Param = {
  name: string;
  in: string;
  required?: boolean;
  description?: string;
  schema?: {
    type?: string;
    enum?: unknown[];
    default?: unknown;
    items?: { type?: string };
  };
};

type ResponseObj = {
  description?: string;
  content?: Record<string, unknown>;
  headers?: Record<string, { description?: string }>;
};

type Ref = { $ref: string };

function resolveRef<T>(spec: Spec, value: T | Ref): T {
  if (value && typeof value === "object" && "$ref" in value) {
    const parts = (value as Ref).$ref.replace(/^#\//, "").split("/");
    let node: unknown = spec;
    for (const p of parts) node = (node as Record<string, unknown>)?.[p];
    return node as T;
  }
  return value as T;
}

const METHOD_COLORS: Record<string, string> = {
  get: "bg-sky-100 text-sky-800",
  post: "bg-emerald-100 text-emerald-800",
  put: "bg-amber-100 text-amber-800",
  patch: "bg-violet-100 text-violet-800",
  delete: "bg-rose-100 text-rose-800",
};

function schemaLabel(p: Param): string {
  const s = p.schema;
  if (!s) return "";
  if (s.enum) return s.enum.map(String).join(" | ");
  if (s.type === "array") return `${s.items?.type ?? "any"}[]`;
  return s.type ?? "";
}

export default async function ApiDocsPage() {
  await requireUser();
  const raw = await readFile(path.join(process.cwd(), "openapi.yaml"), "utf8");
  const spec = parse(raw) as Spec;

  // Group operations by their first tag, preserving the spec's tag order.
  const groups = (spec.tags ?? []).map((tag) => ({
    tag,
    ops: Object.entries(spec.paths).flatMap(([p, methods]) =>
      Object.entries(methods)
        .filter(([, op]) => (op.tags ?? [])[0] === tag.name)
        .map(([method, op]) => ({ path: p, method, op }))
    ),
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-baseline gap-3">
        <h1 className="text-xl font-bold">{spec.info.title}</h1>
        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
          v{spec.info.version}
        </span>
        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
          OpenAPI 3.1
        </span>
        <a
          href="/api/openapi"
          className="text-sm font-medium text-sky-700 hover:underline"
        >
          Raw spec (YAML) →
        </a>
      </div>

      {spec.info.description && (
        <Card title="Overview">
          <p className="text-sm whitespace-pre-wrap text-slate-600">
            {spec.info.description.trim()}
          </p>
        </Card>
      )}

      {groups.map(({ tag, ops }) => (
        <section key={tag.name} className="space-y-4">
          <div className="flex items-baseline gap-3">
            <h2 className="text-lg font-semibold capitalize">{tag.name}</h2>
            {tag.description && (
              <span className="text-sm text-slate-500">{tag.description}</span>
            )}
          </div>

          {ops.map(({ path: opPath, method, op }) => (
            <div
              key={method + opPath}
              className="rounded-xl border border-slate-200 bg-white shadow-sm"
            >
              <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-4 py-3">
                <span
                  className={`rounded-md px-2 py-0.5 text-xs font-bold uppercase ${METHOD_COLORS[method] ?? "bg-slate-100 text-slate-600"}`}
                >
                  {method}
                </span>
                <code className="text-sm font-semibold">{opPath}</code>
                <span className="text-sm text-slate-500">{op.summary}</span>
                <span className="ml-auto flex items-center gap-2">
                  {op["x-required-permission"] ? (
                    <span
                      className="rounded-full bg-indigo-100 px-2 py-0.5 text-xs font-medium text-indigo-800"
                      title="Permission required by this endpoint"
                    >
                      requires {op["x-required-permission"]}
                    </span>
                  ) : op.security?.length === 0 ? (
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-500">
                      no session needed
                    </span>
                  ) : (
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
                      signed-in session
                    </span>
                  )}
                </span>
              </div>

              <div className="space-y-4 p-4 text-sm">
                {op.description && (
                  <p className="whitespace-pre-wrap text-slate-600">
                    {op.description.trim()}
                  </p>
                )}

                {op.parameters && op.parameters.length > 0 && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left">
                      <thead>
                        <tr className="border-b border-slate-200 text-xs text-slate-500">
                          <th className="py-1.5 pr-4">Parameter</th>
                          <th className="py-1.5 pr-4">In</th>
                          <th className="py-1.5 pr-4">Type</th>
                          <th className="py-1.5 pr-4">Required</th>
                          <th className="py-1.5">Description</th>
                        </tr>
                      </thead>
                      <tbody>
                        {op.parameters.map((p) => (
                          <tr key={p.name} className="border-b border-slate-100 align-top">
                            <td className="py-1.5 pr-4">
                              <code className="font-medium">{p.name}</code>
                            </td>
                            <td className="py-1.5 pr-4 text-slate-500">{p.in}</td>
                            <td className="py-1.5 pr-4">
                              <code className="text-xs text-slate-500">
                                {schemaLabel(p)}
                                {p.schema?.default !== undefined
                                  ? ` = ${String(p.schema.default)}`
                                  : ""}
                              </code>
                            </td>
                            <td className="py-1.5 pr-4 text-slate-500">
                              {p.required ? "yes" : "no"}
                            </td>
                            <td className="py-1.5 whitespace-pre-wrap text-slate-600">
                              {p.description?.trim()}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {op.responses && (
                  <div>
                    <div className="mb-1 text-xs font-semibold text-slate-500">
                      Responses
                    </div>
                    <ul className="space-y-1">
                      {Object.entries(op.responses).map(([status, r]) => {
                        const res = resolveRef<ResponseObj>(spec, r);
                        return (
                          <li key={status} className="flex items-baseline gap-2">
                            <code
                              className={`rounded px-1.5 py-0.5 text-xs font-bold ${
                                status.startsWith("2")
                                  ? "bg-emerald-100 text-emerald-800"
                                  : status.startsWith("3")
                                    ? "bg-sky-100 text-sky-800"
                                    : "bg-rose-100 text-rose-800"
                              }`}
                            >
                              {status}
                            </code>
                            <span className="text-slate-600">
                              {res?.description?.trim()}
                              {res?.content && (
                                <span className="text-xs text-slate-400">
                                  {" "}
                                  ({Object.keys(res.content).join(", ")})
                                </span>
                              )}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}
