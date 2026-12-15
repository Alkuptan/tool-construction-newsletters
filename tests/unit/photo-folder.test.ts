import { describe, expect, it } from "vitest";
import { readPhotoTree, type FsDirectoryHandle, type FsFileHandle } from "@/lib/photos/folder";

type Tree = { [name: string]: Tree | string };
function dir(name: string, tree: Tree): FsDirectoryHandle {
  return {
    kind: "directory",
    name,
    async *values() {
      for (const [n, v] of Object.entries(tree)) {
        if (typeof v === "string") {
          const file: FsFileHandle = {
            kind: "file",
            name: n,
            getFile: async () => new File([v], n, { lastModified: 1 }),
          };
          yield file;
        } else yield dir(n, v);
      }
    },
  };
}

describe("reading a connected folder", () => {
  it("lists only photos, with paths from the folder's name, skipping hidden folders", async () => {
    const root = dir("Units", {
      "fanadir shores": { "fs0-03": { "1.JPG": "x", "notes.pdf": "x" } },
      ".thumbs": { "a.jpg": "x" },
      "top.png": "x",
    });
    const { files, truncated } = await readPhotoTree(root);
    expect(files.map((f) => f.path).sort()).toEqual([
      "Units/fanadir shores/fs0-03/1.JPG",
      "Units/top.png",
    ]);
    expect(files[0]!.file).toBeInstanceOf(File);
    expect(truncated).toBe(false);
  });
});
