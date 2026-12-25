const api = globalThis.browser;
let lastPickedDestination = null;

function cleanHost(value) {
  return value.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
}

function pathSegments(path) {
  return path.split("/").filter(Boolean);
}

function matchPath(pathname, pattern) {
  const pathParts = pathSegments(pathname);
  const patternParts = pathSegments(pattern);

  function search(pathIndex, patternIndex, captures) {
    if (patternIndex === patternParts.length) {
      return {
        captures,
        remainder: pathParts.slice(pathIndex)
      };
    }

    const patternPart = patternParts[patternIndex];

    if (patternPart !== "*") {
      if (pathParts[pathIndex] !== patternPart) return null;
      return search(pathIndex + 1, patternIndex + 1, captures);
    }

    // A * matches one or more path segments. Try the longest match first.
    const maxLength = pathParts.length - pathIndex;
    for (let length = maxLength; length >= 1; length--) {
      const capture = pathParts.slice(pathIndex, pathIndex + length);
      const result = search(
        pathIndex + length,
        patternIndex + 1,
        [...captures, capture]
      );
      if (result) return result;
    }

    return null;
  }

  return search(0, 0, []);
}

function buildPath(toPattern, captures, remainder) {
  let captureIndex = 0;
  let remainderUsed = false;
  const destinationParts = [];

  for (const part of pathSegments(toPattern)) {
    if (part !== "*") {
      destinationParts.push(part);
      continue;
    }

    if (captureIndex < captures.length) {
      destinationParts.push(...captures[captureIndex++]);
    } else {
      // A final destination * passes through any unmatched path segments.
      destinationParts.push(...remainder);
      remainderUsed = true;
    }
  }

  if (!remainderUsed) {
    destinationParts.push(...remainder);
  }

  return "/" + destinationParts.join("/");
}

api.webRequest.onBeforeRequest.addListener(
  async (details) => {
    if (details.type !== "main_frame") return;

    const data = await api.storage.local.get("rules");
    const url = new URL(details.url);
    const matches = [];

    for (const rule of data.rules || []) {
      if (rule.enabled === false) continue;
      if (url.hostname.toLowerCase() !== cleanHost(rule.sourceHost || "")) continue;

      const fromPattern = rule.fromPrefix || "";
      const match = matchPath(url.pathname, fromPattern);
      if (!match) continue;

      matches.push({
        rule,
        match,
        fromPattern,
        toPattern: rule.toPrefix || ""
      });
    }

    if (matches.length === 0) return;

    // Randomize only among rules with the same path mapping.
    const first = matches[0];
    const equivalent = matches.filter(({ fromPattern, toPattern }) =>
      fromPattern === first.fromPattern &&
      toPattern === first.toPattern
    );

    // Avoid picking the previous destination again when alternatives exist.
    let choices = equivalent;
    if (equivalent.length > 1 && lastPickedDestination) {
      const alternatives = equivalent.filter(({ rule }) =>
        cleanHost(rule.destinationHost || "") !== lastPickedDestination
      );
      if (alternatives.length > 0) choices = alternatives;
    }

    const chosen = choices[Math.floor(Math.random() * choices.length)];
    lastPickedDestination = cleanHost(chosen.rule.destinationHost || "");

    const destination = new URL(url.href);
    destination.hostname = lastPickedDestination;
    destination.pathname = chosen.rule.stripPath
      ? "/"
      : buildPath(
          chosen.toPattern,
          chosen.match.captures,
          chosen.match.remainder
        );

    return { redirectUrl: destination.href };
  },
  { urls: ["<all_urls>"], types: ["main_frame"] },
  ["blocking"]
);
