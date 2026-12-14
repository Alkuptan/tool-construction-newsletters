// The merge engine (M2) — one pure TypeScript module, no browser or server
// dependencies (DECISIONS 0004): the template reader, filling a template for
// one unit, and that unit's field values.
export * from "./fields";
export * from "./template-reader";
export * from "./text";
export {
  unzip,
  entryBytes,
  entryText,
  zipText,
  naturalCompare,
  type Zip,
  type ZipEntry,
} from "./zip";
export { fillTemplate, replaceInParagraph, type FillResult } from "./fill";
export * from "./values";
