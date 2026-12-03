import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SceneEditor } from "./scene-editor";
import type { TemplateScene } from "@/modules/signatures";

const scene: TemplateScene = {
  width: 400,
  height: 100,
  backgroundAssetId: "background",
  fields: [{
    id: "name",
    key: "fullName",
    required: true,
    x: 24,
    y: 20,
    width: 100,
    height: 20,
    fontAssetId: "font",
    fontSize: 18,
    color: "#FFFFFF",
    align: "left",
  }],
};

describe("SceneEditor", () => {
  it("renders a keyboard-focusable field and the available-field controls", () => {
    const html = renderToStaticMarkup(
      <SceneEditor
        scene={scene}
        selectedFieldId="name"
        onSceneChange={() => undefined}
        onSelectField={() => undefined}
        values={{
          employeeNumber: "001",
          fullName: "Ada Lovelace",
          position: "Directora",
          department: "Tecnología",
          email: "ada@example.com",
          phone: "555-0100",
          companyName: "Shades de México",
        }}
      />,
    );
    expect(html).toContain("Ada Lovelace");
    expect(html).toContain("Agregar campo");
    expect(html).toContain("Número de empleado");
    expect(html).toContain("aria-label=\"Campo de Nombre completo: Ada Lovelace\"");
    expect(html).toContain("font-size:4.5cqw");
    expect(html).not.toContain("font-size:18%");
    expect(html).toContain("p-0");
  });
});
