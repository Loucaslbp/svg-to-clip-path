const SVG_EXAMPLE = `<svg width="299" height="55" viewBox="0 0 299 55" fill="none" xmlns="http://www.w3.org/2000/svg">
  <path d="M9.20441 1.11307L294.691 0L299 55L0 51.2404L9.20441 1.11307Z" fill="#D12737"/>
</svg>`;

const CSS_EXAMPLE = `.shape {
  clip-path: polygon(
    3.08% 2.02%,
    98.56% 0%,
    100% 100%,
    0% 93.16%
  );
}`;

const modeButtons = [...document.querySelectorAll(".mode-button")];
const panels = [...document.querySelectorAll("[data-panel]")];
const svgInput = document.querySelector("#svg-input");
const cssInput = document.querySelector("#css-input");
const classNameInput = document.querySelector("#class-name");
const viewBoxWidthInput = document.querySelector("#viewbox-width");
const viewBoxHeightInput = document.querySelector("#viewbox-height");
const primaryOutput = document.querySelector("#primary-output");
const recommendation = document.querySelector("#recommendation");
const alternatives = document.querySelector("#alternatives");
const status = document.querySelector("#status");
const htmlPreview = document.querySelector("#html-preview");
const svgPreview = document.querySelector("#svg-preview");

document.querySelector("#load-svg-example").addEventListener("click", () => {
  svgInput.value = SVG_EXAMPLE;
  classNameInput.value = "trapeze";
  convertSvgToClipPath();
});

document.querySelector("#load-css-example").addEventListener("click", () => {
  cssInput.value = CSS_EXAMPLE;
  viewBoxWidthInput.value = "100";
  viewBoxHeightInput.value = "100";
  convertClipPathToSvg();
});

document.querySelector("#convert-svg-button").addEventListener("click", convertSvgToClipPath);
document.querySelector("#convert-css-button").addEventListener("click", convertClipPathToSvg);
document.querySelector("#copy-css-button").addEventListener("click", () => copyOutput(primaryOutput.textContent));
document.querySelector("#copy-svg-button").addEventListener("click", () => copyOutput(primaryOutput.textContent));

modeButtons.forEach((button) => {
  button.addEventListener("click", () => {
    const mode = button.dataset.mode;

    modeButtons.forEach((item) => item.classList.toggle("is-active", item === button));
    panels.forEach((panel) => panel.classList.toggle("is-hidden", panel.dataset.panel !== mode));
    clearResults();
  });
});

function clearResults() {
  primaryOutput.textContent = "";
  recommendation.textContent = "Aucune analyse.";
  alternatives.textContent = "Aucune alternative.";
  htmlPreview.style.display = "none";
  svgPreview.style.display = "none";
  svgPreview.innerHTML = "";
  setStatus("En attente.");
}

function setStatus(message, state = "idle") {
  status.textContent = message;
  status.dataset.state = state;
}

async function copyOutput(value) {
  const text = value.trim();

  if (!text) {
    setStatus("Aucun résultat à copier.", "error");
    return;
  }

  try {
    await navigator.clipboard.writeText(text);
    setStatus("Résultat copié.", "success");
  } catch {
    setStatus("Impossible de copier automatiquement.", "error");
  }
}

function parseNumberList(value) {
  return (value.match(/-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) || []).map(Number);
}

function round(value) {
  return Number((Math.round(value * 100) / 100).toFixed(2));
}

function percent(value) {
  return `${round(value)}%`;
}

function px(value) {
  return `${round(value)}px`;
}

function sanitizeClassName(value) {
  return (
    value
      .trim()
      .replace(/[^a-zA-Z0-9_-]+/g, "-")
      .replace(/^-+|-+$/g, "") || "shape"
  );
}

function extractSvgMetrics(svg) {
  const viewBox = svg.getAttribute("viewBox");
  const widthNumbers = parseNumberList(svg.getAttribute("width") || "");
  const heightNumbers = parseNumberList(svg.getAttribute("height") || "");

  if (viewBox) {
    const [minX, minY, width, height] = parseNumberList(viewBox);

    if ([minX, minY, width, height].every(Number.isFinite) && width > 0 && height > 0) {
      return {
        minX,
        minY,
        width,
        height,
        cssWidth: widthNumbers[0] || width,
        cssHeight: heightNumbers[0] || height,
      };
    }
  }

  if ((widthNumbers[0] || 0) > 0 && (heightNumbers[0] || 0) > 0) {
    return {
      minX: 0,
      minY: 0,
      width: widthNumbers[0],
      height: heightNumbers[0],
      cssWidth: widthNumbers[0],
      cssHeight: heightNumbers[0],
    };
  }

  throw new Error("Le SVG doit avoir un viewBox ou un width/height numérique.");
}

function getRelevantShapes(svg) {
  return [...svg.querySelectorAll("path, polygon, polyline, rect, circle, ellipse")]
    .filter((shape) => !shape.closest("defs"))
    .filter((shape) => !shape.closest("clipPath"));
}

function getFill(svg, shapes) {
  for (const shape of shapes) {
    const fill = shape.getAttribute("fill");
    if (fill && fill !== "none" && fill !== "transparent") {
      return fill;
    }
  }

  const svgFill = svg.getAttribute("fill");
  if (svgFill && svgFill !== "none" && svgFill !== "transparent") {
    return svgFill;
  }

  return "#111111";
}

function removeClosingPoint(points) {
  if (points.length < 2) {
    return points;
  }

  const first = points[0];
  const last = points.at(-1);
  if (Math.abs(first.x - last.x) < 0.000001 && Math.abs(first.y - last.y) < 0.000001) {
    return points.slice(0, -1);
  }
  return points;
}

function tokenizePath(pathData) {
  return pathData.match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/g) || [];
}

function parseLinearPathToPoints(pathData) {
  const tokens = tokenizePath(pathData);
  if (!tokens.length) {
    throw new Error("Path vide.");
  }

  const points = [];
  let index = 0;
  let command = "";
  let current = { x: 0, y: 0 };
  let start = null;

  const readNumber = () => {
    const token = tokens[index];
    if (token === undefined || /[a-zA-Z]/.test(token)) {
      throw new Error("Path incomplet.");
    }
    index += 1;
    return Number(token);
  };

  const hasNumberAhead = () => index < tokens.length && !/[a-zA-Z]/.test(tokens[index]);

  while (index < tokens.length) {
    if (/[a-zA-Z]/.test(tokens[index])) {
      command = tokens[index];
      index += 1;
    } else if (!command) {
      throw new Error("Commande manquante.");
    }

    if ("CcSsQqTtAa".includes(command)) {
      throw new Error("Path non linéaire.");
    }

    if (command === "Z" || command === "z") {
      if (start) {
        current = { ...start };
      }
      continue;
    }

    if (command === "M" || command === "m") {
      if (start && points.length > 0) {
        throw new Error("Plusieurs sous-chemins détectés.");
      }

      const relative = command === "m";
      current = {
        x: relative ? current.x + readNumber() : readNumber(),
        y: relative ? current.y + readNumber() : readNumber(),
      };
      points.push({ ...current });
      start = { ...current };

      while (hasNumberAhead()) {
        const x = readNumber();
        const y = readNumber();
        current = {
          x: relative ? current.x + x : x,
          y: relative ? current.y + y : y,
        };
        points.push({ ...current });
      }
      continue;
    }

    if (command === "L" || command === "l") {
      const relative = command === "l";
      while (hasNumberAhead()) {
        const x = readNumber();
        const y = readNumber();
        current = {
          x: relative ? current.x + x : x,
          y: relative ? current.y + y : y,
        };
        points.push({ ...current });
      }
      continue;
    }

    if (command === "H" || command === "h") {
      const relative = command === "h";
      while (hasNumberAhead()) {
        const x = readNumber();
        current = {
          x: relative ? current.x + x : x,
          y: current.y,
        };
        points.push({ ...current });
      }
      continue;
    }

    if (command === "V" || command === "v") {
      const relative = command === "v";
      while (hasNumberAhead()) {
        const y = readNumber();
        current = {
          x: current.x,
          y: relative ? current.y + y : y,
        };
        points.push({ ...current });
      }
      continue;
    }

    throw new Error(`Commande non prise en charge: ${command}`);
  }

  return removeClosingPoint(points);
}

function shapeToLinearPoints(shape) {
  const tag = shape.tagName.toLowerCase();

  if (tag === "polygon" || tag === "polyline") {
    const numbers = parseNumberList(shape.getAttribute("points") || "");
    if (numbers.length < 6 || numbers.length % 2 !== 0) {
      throw new Error("Points invalides.");
    }
    const points = [];
    for (let i = 0; i < numbers.length; i += 2) {
      points.push({ x: numbers[i], y: numbers[i + 1] });
    }
    return removeClosingPoint(points);
  }

  if (tag === "rect") {
    const x = Number(shape.getAttribute("x") || 0);
    const y = Number(shape.getAttribute("y") || 0);
    const width = Number(shape.getAttribute("width") || 0);
    const height = Number(shape.getAttribute("height") || 0);
    const rx = Number(shape.getAttribute("rx") || 0);
    const ry = Number(shape.getAttribute("ry") || 0);

    if (rx > 0 || ry > 0) {
      throw new Error("Rect arrondi.");
    }

    return [
      { x, y },
      { x: x + width, y },
      { x: x + width, y: y + height },
      { x, y: y + height },
    ];
  }

  if (tag === "path") {
    return parseLinearPathToPoints(shape.getAttribute("d") || "");
  }

  throw new Error("Forme non linéaire.");
}

function shapeToPathData(shape) {
  const tag = shape.tagName.toLowerCase();

  if (tag === "path") {
    return shape.getAttribute("d") || "";
  }

  if (tag === "polygon" || tag === "polyline") {
    const points = shapeToLinearPoints(shape);
    return pointsToSvgPath(points, true);
  }

  if (tag === "rect") {
    const x = Number(shape.getAttribute("x") || 0);
    const y = Number(shape.getAttribute("y") || 0);
    const width = Number(shape.getAttribute("width") || 0);
    const height = Number(shape.getAttribute("height") || 0);
    const rx = Number(shape.getAttribute("rx") || 0);
    const ry = Number(shape.getAttribute("ry") || 0);

    if (rx > 0 || ry > 0) {
      return `M ${x} ${y} H ${x + width} V ${y + height} H ${x} Z`;
    }

    return `M ${x} ${y} H ${x + width} V ${y + height} H ${x} Z`;
  }

  if (tag === "circle") {
    const cx = Number(shape.getAttribute("cx") || 0);
    const cy = Number(shape.getAttribute("cy") || 0);
    const r = Number(shape.getAttribute("r") || 0);
    return `M ${cx - r} ${cy} A ${r} ${r} 0 1 0 ${cx + r} ${cy} A ${r} ${r} 0 1 0 ${cx - r} ${cy} Z`;
  }

  if (tag === "ellipse") {
    const cx = Number(shape.getAttribute("cx") || 0);
    const cy = Number(shape.getAttribute("cy") || 0);
    const rx = Number(shape.getAttribute("rx") || 0);
    const ry = Number(shape.getAttribute("ry") || 0);
    return `M ${cx - rx} ${cy} A ${rx} ${ry} 0 1 0 ${cx + rx} ${cy} A ${rx} ${ry} 0 1 0 ${cx - rx} ${cy} Z`;
  }

  throw new Error("Impossible de convertir cette forme en path.");
}

function pointsToSvgPath(points, closePath = true) {
  if (!points.length) {
    return "";
  }

  const commands = [`M ${round(points[0].x)} ${round(points[0].y)}`];
  for (let i = 1; i < points.length; i += 1) {
    commands.push(`L ${round(points[i].x)} ${round(points[i].y)}`);
  }
  if (closePath) {
    commands.push("Z");
  }
  return commands.join(" ");
}

function pointsToPolygon(points, metrics) {
  return points
    .map(({ x, y }) => `${percent(((x - metrics.minX) / metrics.width) * 100)} ${percent(((y - metrics.minY) / metrics.height) * 100)}`)
    .join(",\n    ");
}

function getRectClip(shape, metrics) {
  const x = Number(shape.getAttribute("x") || 0);
  const y = Number(shape.getAttribute("y") || 0);
  const width = Number(shape.getAttribute("width") || 0);
  const height = Number(shape.getAttribute("height") || 0);
  const right = metrics.width - (x + width - metrics.minX);
  const bottom = metrics.height - (y + height - metrics.minY);

  return `inset(${percent(((y - metrics.minY) / metrics.height) * 100)} ${percent((right / metrics.width) * 100)} ${percent((bottom / metrics.height) * 100)} ${percent(((x - metrics.minX) / metrics.width) * 100)})`;
}

function getCircleClip(shape, metrics) {
  const cx = Number(shape.getAttribute("cx") || 0);
  const cy = Number(shape.getAttribute("cy") || 0);
  const r = Number(shape.getAttribute("r") || 0);
  const radius = (r / Math.min(metrics.width, metrics.height)) * 100;
  return `circle(${percent(radius)} at ${percent(((cx - metrics.minX) / metrics.width) * 100)} ${percent(((cy - metrics.minY) / metrics.height) * 100)})`;
}

function getEllipseClip(shape, metrics) {
  const cx = Number(shape.getAttribute("cx") || 0);
  const cy = Number(shape.getAttribute("cy") || 0);
  const rx = Number(shape.getAttribute("rx") || 0);
  const ry = Number(shape.getAttribute("ry") || 0);

  return `ellipse(${percent((rx / metrics.width) * 100)} ${percent((ry / metrics.height) * 100)} at ${percent(((cx - metrics.minX) / metrics.width) * 100)} ${percent(((cy - metrics.minY) / metrics.height) * 100)})`;
}

function buildUrlClipSnippet(svg, metrics, className) {
  const clipId = `${className}-clip`;
  const inner = getRelevantShapes(svg)
    .map((shape) => {
      const clone = shape.cloneNode(true);
      clone.removeAttribute("fill");
      clone.setAttribute("fill", "black");
      return clone.outerHTML;
    })
    .join("\n    ");

  const svgSnippet = `<svg width="0" height="0" aria-hidden="true">
  <defs>
    <clipPath id="${clipId}" clipPathUnits="userSpaceOnUse">
      ${inner}
    </clipPath>
  </defs>
</svg>`;

  const cssSnippet = `.${className} {\n  width: ${px(metrics.cssWidth)};\n  height: ${px(metrics.cssHeight)};\n  background: currentColor;\n  clip-path: url(#${clipId});\n}`;

  return `${svgSnippet}\n\n${cssSnippet}`;
}

function buildPathClipSnippet(pathData, metrics, className, fill) {
  return `.${className} {\n  width: ${px(metrics.cssWidth)};\n  height: ${px(metrics.cssHeight)};\n  background: ${fill};\n  clip-path: path("${pathData.replace(/\s+/g, " ").trim()}");\n}`;
}

function buildBasicSnippet(functionValue, metrics, className, fill) {
  return `.${className} {\n  width: ${px(metrics.cssWidth)};\n  height: ${px(metrics.cssHeight)};\n  background: ${fill};\n  clip-path: ${functionValue};\n}`;
}

function renderAlternatives(items) {
  if (!items.length) {
    alternatives.textContent = "Aucune alternative.";
    return;
  }

  alternatives.innerHTML = items
    .map(
      (item) => `<article class="alt-card"><h3>${escapeHtml(item.title)}</h3><p>${escapeHtml(item.description)}</p><pre>${escapeHtml(item.code)}</pre></article>`
    )
    .join("");
}

function escapeHtml(value) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function renderHtmlPreview(clipValue, fill, metrics) {
  svgPreview.style.display = "none";
  svgPreview.innerHTML = "";
  htmlPreview.style.display = "block";
  htmlPreview.style.setProperty("--preview-fill", fill);
  htmlPreview.style.setProperty("--preview-ratio", `${metrics.width} / ${metrics.height}`);
  htmlPreview.style.setProperty("--preview-clip", clipValue);
}

function renderSvgPreview(markup) {
  htmlPreview.style.display = "none";
  svgPreview.style.display = "block";
  svgPreview.innerHTML = markup;
}

function convertSvgToClipPath() {
  const rawSvg = svgInput.value.trim();
  if (!rawSvg) {
    setStatus("Colle un SVG.", "error");
    return;
  }

  try {
    const parsed = new DOMParser().parseFromString(rawSvg, "image/svg+xml");
    if (parsed.querySelector("parsererror")) {
      throw new Error("Le SVG est invalide.");
    }

    const svg = parsed.querySelector("svg");
    if (!svg) {
      throw new Error("Aucune balise <svg> trouvée.");
    }

    const metrics = extractSvgMetrics(svg);
    const shapes = getRelevantShapes(svg);
    if (!shapes.length) {
      throw new Error("Aucune forme exploitable dans le SVG.");
    }

    const className = sanitizeClassName(classNameInput.value);
    const fill = getFill(svg, shapes);
    const alternativesList = [];

    let primaryCode = "";
    let primaryClipValue = "";
    let primaryExplanation = "";
    let previewMode = "html";

    if (shapes.length === 1) {
      const shape = shapes[0];
      const tag = shape.tagName.toLowerCase();

      if (tag === "rect" && !(Number(shape.getAttribute("rx") || 0) > 0 || Number(shape.getAttribute("ry") || 0) > 0)) {
        primaryClipValue = getRectClip(shape, metrics);
        primaryCode = buildBasicSnippet(primaryClipValue, metrics, className, fill);
        primaryExplanation = "Rectangle simple détecté: `inset()` est la sortie la plus lisible et la plus robuste.";
        alternativesList.push({
          title: "Alternative en `xywh()`",
          description: "Syntaxe rectangle moderne, mais moins connue que `inset()`.",
          code: `clip-path: xywh(${percent(((Number(shape.getAttribute("x") || 0) - metrics.minX) / metrics.width) * 100)} ${percent(((Number(shape.getAttribute("y") || 0) - metrics.minY) / metrics.height) * 100)} ${percent((Number(shape.getAttribute("width") || 0) / metrics.width) * 100)} ${percent((Number(shape.getAttribute("height") || 0) / metrics.height) * 100)});`,
        });
      } else if (tag === "circle") {
        primaryClipValue = getCircleClip(shape, metrics);
        primaryCode = buildBasicSnippet(primaryClipValue, metrics, className, fill);
        primaryExplanation = "Cercle détecté: `circle()` est plus court et plus clair qu’un `path()` ou un `polygon()`.";
      } else if (tag === "ellipse") {
        primaryClipValue = getEllipseClip(shape, metrics);
        primaryCode = buildBasicSnippet(primaryClipValue, metrics, className, fill);
        primaryExplanation = "Ellipse détectée: `ellipse()` est la sortie la plus naturelle.";
      } else {
        try {
          const points = shapeToLinearPoints(shape);
          primaryClipValue = `polygon(\n    ${pointsToPolygon(points, metrics)}\n  )`;
          primaryCode = buildBasicSnippet(primaryClipValue, metrics, className, fill);
          primaryExplanation = "Forme simple composée de segments droits: `polygon()` est recommandé, car il reste responsive avec des pourcentages.";

          const pathData = shapeToPathData(shape);
          alternativesList.push({
            title: "Alternative exacte en `path()`",
            description: "Pratique si tu veux conserver un path unique, mais les valeurs sont en pixels et suivent moins bien les redimensionnements.",
            code: buildPathClipSnippet(pathData, metrics, className, fill),
          });
        } catch {
          const pathData = shapeToPathData(shape);
          primaryClipValue = `path("${pathData.replace(/\s+/g, " ").trim()}")`;
          primaryCode = buildPathClipSnippet(pathData, metrics, className, fill);
          primaryExplanation = "Path unique complexe détecté: `path()` conserve mieux la forme qu’un `polygon()`, mais il n’est pas idéal pour une mise à l’échelle responsive.";
          previewMode = "svg";
          alternativesList.push({
            title: "Alternative exacte en `url(#clip)`",
            description: "Si tu veux la fidélité maximale et un meilleur comportement sur des SVG plus riches.",
            code: buildUrlClipSnippet(svg, metrics, className),
          });
        }
      }
    } else {
      primaryCode = buildUrlClipSnippet(svg, metrics, className);
      primaryExplanation = "Plusieurs formes détectées: la solution la plus sûre est un `clip-path: url(#clip)` avec un `<clipPath>` SVG. C’est la sortie exacte pour les SVG complexes ou multi-path.";
      previewMode = "svg";

      const mergedPath = shapes.map(shapeToPathData).join(" ");
      alternativesList.push({
        title: "Alternative en `path()`",
        description: "Possible pour condenser plusieurs sous-chemins dans une seule fonction, mais moins robuste au redimensionnement car les coordonnées restent en pixels.",
        code: buildPathClipSnippet(mergedPath, metrics, className, fill),
      });
    }

    primaryOutput.textContent = primaryCode;
    recommendation.textContent = primaryExplanation;
    renderAlternatives(alternativesList);
    if (previewMode === "svg") {
      renderSvgPreview(rawSvg);
    } else {
      renderHtmlPreview(primaryClipValue, fill, metrics);
    }

    setStatus("Analyse terminée.", "success");
  } catch (error) {
    clearResults();
    setStatus(error.message, "error");
  }
}

function extractClipFunction(raw) {
  const match = raw.match(/clip-path\s*:\s*([^;]+);?/i);
  return (match ? match[1] : raw).trim();
}

function parseCoordinatesList(value) {
  const pairRegex = /(-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)(%|px)?\s+(-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)(%|px)?/gi;
  const points = [];
  let result = pairRegex.exec(value);

  while (result) {
    points.push({
      x: Number(result[1]),
      xUnit: result[2] || "",
      y: Number(result[3]),
      yUnit: result[4] || "",
    });
    result = pairRegex.exec(value);
  }

  return points;
}

function resolveLength(value, unit, reference) {
  return unit === "%" ? (value / 100) * reference : value;
}

function parsePolygonClip(raw, width, height) {
  const inside = raw.slice(raw.indexOf("(") + 1, raw.lastIndexOf(")"));
  const points = parseCoordinatesList(inside).map((point) => ({
    x: resolveLength(point.x, point.xUnit, width),
    y: resolveLength(point.y, point.yUnit, height),
  }));

  if (points.length < 3) {
    throw new Error("Polygon invalide.");
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}">
  <polygon points="${points.map((point) => `${round(point.x)},${round(point.y)}`).join(" ")}" fill="#111111" />
</svg>`;
}

function parsePathClip(raw, width, height) {
  const match = raw.match(/path\(\s*(?:evenodd|nonzero)?\s*,?\s*["']([\s\S]+?)["']\s*\)/i);
  if (!match) {
    throw new Error("path() invalide.");
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}">
  <path d="${match[1]}" fill="#111111" />
</svg>`;
}

function parseInsetClip(raw, width, height) {
  const inside = raw.slice(raw.indexOf("(") + 1, raw.lastIndexOf(")")).replace(/\s+round[\s\S]+$/i, "").trim();
  const values = inside.split(/\s+/).filter(Boolean);
  if (!values.length || values.length > 4) {
    throw new Error("inset() invalide.");
  }

  const expanded = [values[0], values[1] || values[0], values[2] || values[0], values[3] || values[1] || values[0]];
  const top = parseCssLength(expanded[0], height);
  const right = parseCssLength(expanded[1], width);
  const bottom = parseCssLength(expanded[2], height);
  const left = parseCssLength(expanded[3], width);
  const rectWidth = width - left - right;
  const rectHeight = height - top - bottom;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}">
  <rect x="${round(left)}" y="${round(top)}" width="${round(rectWidth)}" height="${round(rectHeight)}" fill="#111111" />
</svg>`;
}

function parseCircleClip(raw, width, height) {
  const match = raw.match(/circle\(\s*([^) ]+)(?:\s+at\s+([^)]+))?\)/i);
  if (!match) {
    throw new Error("circle() invalide.");
  }

  const radius = parseCssLength(match[1], Math.min(width, height));
  const position = (match[2] || "50% 50%").trim().split(/\s+/);
  const cx = parseCssLength(position[0], width);
  const cy = parseCssLength(position[1] || "50%", height);

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}">
  <circle cx="${round(cx)}" cy="${round(cy)}" r="${round(radius)}" fill="#111111" />
</svg>`;
}

function parseEllipseClip(raw, width, height) {
  const match = raw.match(/ellipse\(\s*([^) ]+)\s+([^) ]+)(?:\s+at\s+([^)]+))?\)/i);
  if (!match) {
    throw new Error("ellipse() invalide.");
  }

  const rx = parseCssLength(match[1], width);
  const ry = parseCssLength(match[2], height);
  const position = (match[3] || "50% 50%").trim().split(/\s+/);
  const cx = parseCssLength(position[0], width);
  const cy = parseCssLength(position[1] || "50%", height);

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}">
  <ellipse cx="${round(cx)}" cy="${round(cy)}" rx="${round(rx)}" ry="${round(ry)}" fill="#111111" />
</svg>`;
}

function parseRectClip(raw, width, height) {
  const match = raw.match(/rect\(\s*([^,]+),\s*([^,]+),\s*([^,]+),\s*([^)]+)\)/i);
  if (!match) {
    throw new Error("rect() invalide.");
  }

  const top = parseCssLength(match[1], height);
  const right = parseCssLength(match[2], width);
  const bottom = parseCssLength(match[3], height);
  const left = parseCssLength(match[4], width);

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}">
  <rect x="${round(left)}" y="${round(top)}" width="${round(right - left)}" height="${round(bottom - top)}" fill="#111111" />
</svg>`;
}

function parseXywhClip(raw, width, height) {
  const inside = raw.slice(raw.indexOf("(") + 1, raw.lastIndexOf(")")).replace(/\s+round[\s\S]+$/i, "").trim();
  const values = inside.split(/\s+/).filter(Boolean);
  if (values.length < 4) {
    throw new Error("xywh() invalide.");
  }

  const x = parseCssLength(values[0], width);
  const y = parseCssLength(values[1], height);
  const boxWidth = parseCssLength(values[2], width);
  const boxHeight = parseCssLength(values[3], height);

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}">
  <rect x="${round(x)}" y="${round(y)}" width="${round(boxWidth)}" height="${round(boxHeight)}" fill="#111111" />
</svg>`;
}

function parseCssLength(token, reference) {
  const match = String(token).trim().match(/^(-?(?:\d+\.?\d*|\.\d+))(%)?$/);
  if (!match) {
    throw new Error(`Valeur non prise en charge: ${token}`);
  }
  const value = Number(match[1]);
  return match[2] === "%" ? (value / 100) * reference : value;
}

function convertClipPathToSvg() {
  const width = Number(viewBoxWidthInput.value);
  const height = Number(viewBoxHeightInput.value);
  const raw = cssInput.value.trim();

  if (!raw) {
    setStatus("Colle un clip-path CSS.", "error");
    return;
  }

  if (width <= 0 || height <= 0) {
    setStatus("Le viewBox doit avoir une largeur et une hauteur positives.", "error");
    return;
  }

  try {
    const clipValue = extractClipFunction(raw);
    let svgMarkup = "";
    let explanation = "";
    const alternativesList = [];

    if (clipValue.startsWith("polygon(")) {
      svgMarkup = parsePolygonClip(clipValue, width, height);
      explanation = "`polygon()` converti en `<polygon>` SVG.";
      alternativesList.push({
        title: "Alternative en `<path>`",
        description: "Pratique si tu préfères manipuler un seul path.",
        code: (() => {
          const points = parseCoordinatesList(clipValue).map((point) => ({
            x: resolveLength(point.x, point.xUnit, width),
            y: resolveLength(point.y, point.yUnit, height),
          }));
          return `<path d="${pointsToSvgPath(points, true)}" fill="#111111" />`;
        })(),
      });
    } else if (clipValue.startsWith("path(")) {
      svgMarkup = parsePathClip(clipValue, width, height);
      explanation = "`path()` converti en `<path>` SVG.";
    } else if (clipValue.startsWith("inset(")) {
      svgMarkup = parseInsetClip(clipValue, width, height);
      explanation = "`inset()` converti en `<rect>` SVG.";
    } else if (clipValue.startsWith("circle(")) {
      svgMarkup = parseCircleClip(clipValue, width, height);
      explanation = "`circle()` converti en `<circle>` SVG.";
    } else if (clipValue.startsWith("ellipse(")) {
      svgMarkup = parseEllipseClip(clipValue, width, height);
      explanation = "`ellipse()` converti en `<ellipse>` SVG.";
    } else if (clipValue.startsWith("rect(")) {
      svgMarkup = parseRectClip(clipValue, width, height);
      explanation = "`rect()` converti en `<rect>` SVG.";
    } else if (clipValue.startsWith("xywh(")) {
      svgMarkup = parseXywhClip(clipValue, width, height);
      explanation = "`xywh()` converti en `<rect>` SVG.";
    } else {
      throw new Error("Fonction non prise en charge pour la conversion inverse.");
    }

    primaryOutput.textContent = svgMarkup;
    recommendation.textContent = explanation;
    renderAlternatives(alternativesList);
    renderSvgPreview(svgMarkup);
    setStatus("Conversion inverse terminée.", "success");
  } catch (error) {
    clearResults();
    setStatus(error.message, "error");
  }
}

svgInput.value = SVG_EXAMPLE;
cssInput.value = CSS_EXAMPLE;
convertSvgToClipPath();
