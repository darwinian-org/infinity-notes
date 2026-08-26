// Minimal closed-subset JSON Schema executor for Infinity Notes artifact
// contracts. Executes exactly the keywords used by the repository's declared
// schemas (ledger-schema.json, section-schema.json) so runtime validators
// enforce the same closed contracts the schema documents describe. No
// external dependencies; unsupported keywords fail closed in tests via the
// schema conformance suite there.

const REFS_PREFIX = "#/$defs/";

function at(path, segment) {
  return path === "" ? segment : `${path}/${segment}`;
}

function message(path, text) {
  return `${path === "" ? "<root>" : path}: ${text}`;
}

function typeOf(value) {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  return typeof value;
}

function typeMatches(value, type) {
  switch (type) {
    case "object": return value !== null && typeof value === "object" && !Array.isArray(value);
    case "array": return Array.isArray(value);
    case "string": return typeof value === "string";
    case "boolean": return typeof value === "boolean";
    case "null": return value === null;
    case "number": return typeof value === "number";
    case "integer": return typeof value === "number" && Number.isInteger(value);
    default: return false;
  }
}

function isDateTime(value) {
  if (!/^\d{4}-\d{2}-\d{2}[Tt]\d{2}:\d{2}:\d{2}(\.\d+)?([Zz]|[+-]\d{2}:\d{2})$/.test(value)) {
    return false;
  }
  const parsed = Date.parse(value);
  return Number.isFinite(parsed);
}

function canonicalKey(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return `[${value.map(canonicalKey).join(",")}]`;
  return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonicalKey(value[key])}`).join(",")}}`;
}

function resolveRef(ref, root, path, errors) {
  if (typeof ref !== "string" || !ref.startsWith(REFS_PREFIX)) {
    errors.push(message(path, `unsupported $ref ${String(ref)}`));
    return null;
  }
  const target = root?.$defs?.[ref.slice(REFS_PREFIX.length)];
  if (!target) {
    errors.push(message(path, `unresolvable $ref ${ref}`));
    return null;
  }
  return target;
}

export function validateSchema(value, schema, root = schema, path = "") {
  const errors = [];
  if (schema === true) return errors;
  if (schema === false || schema === undefined || schema === null) {
    errors.push(message(path, "value is not allowed here"));
    return errors;
  }
  if (typeof schema !== "object") {
    errors.push(message(path, "invalid schema node"));
    return errors;
  }

  if (schema.$ref !== undefined) {
    const target = resolveRef(schema.$ref, root, path, errors);
    if (target) errors.push(...validateSchema(value, target, root, path));
    return errors;
  }

  if (Array.isArray(schema.allOf)) {
    for (const sub of schema.allOf) errors.push(...validateSchema(value, sub, root, path));
  }
  if (Array.isArray(schema.anyOf)) {
    const satisfied = schema.anyOf.some((sub) => validateSchema(value, sub, root, path).length === 0);
    if (!satisfied) errors.push(message(path, "must match at least one allowed shape"));
  }
  if (Array.isArray(schema.oneOf)) {
    const matched = schema.oneOf.filter((sub) => validateSchema(value, sub, root, path).length === 0).length;
    if (matched !== 1) errors.push(message(path, `must match exactly one allowed record shape (matched ${matched})`));
  }

  if (schema.type !== undefined) {
    const allowed = Array.isArray(schema.type) ? schema.type : [schema.type];
    if (!allowed.some((type) => typeMatches(value, type))) {
      errors.push(message(path, `must be of type ${allowed.join("|")} but is ${typeOf(value)}`));
    }
  }
  if (schema.const !== undefined && value !== schema.const) {
    errors.push(message(path, `must equal ${JSON.stringify(schema.const)}`));
  }
  if (Array.isArray(schema.enum) && !schema.enum.some((option) => value === option || (Number.isNaN(value) && Number.isNaN(option)))) {
    errors.push(message(path, `must be one of ${schema.enum.map((option) => JSON.stringify(option)).join(", ")}`));
  }

  if (typeof value === "string") {
    if (schema.minLength !== undefined && value.length < schema.minLength) {
      errors.push(message(path, `must be at least ${schema.minLength} characters`));
    }
    if (schema.maxLength !== undefined && value.length > schema.maxLength) {
      errors.push(message(path, `must be at most ${schema.maxLength} characters`));
    }
    if (typeof schema.pattern === "string") {
      try {
        if (!new RegExp(schema.pattern, "u").test(value)) {
          errors.push(message(path, `must match pattern ${schema.pattern}`));
        }
      } catch {
        errors.push(message(path, `schema pattern is invalid: ${schema.pattern}`));
      }
    }
    if (schema.format === "date-time" && !isDateTime(value)) {
      errors.push(message(path, "must be an ISO-8601 date-time"));
    }
  }

  if (typeof value === "number") {
    if (schema.minimum !== undefined && value < schema.minimum) {
      errors.push(message(path, `must be >= ${schema.minimum}`));
    }
    if (schema.maximum !== undefined && value > schema.maximum) {
      errors.push(message(path, `must be <= ${schema.maximum}`));
    }
  }

  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) {
      errors.push(message(path, `must have at least ${schema.minItems} items`));
    }
    if (schema.maxItems !== undefined && value.length > schema.maxItems) {
      errors.push(message(path, `must have at most ${schema.maxItems} items`));
    }
    if (schema.uniqueItems === true) {
      const seen = new Set();
      for (const item of value) {
        const key = canonicalKey(item);
        if (seen.has(key)) {
          errors.push(message(path, "items must be unique"));
          break;
        }
        seen.add(key);
      }
    }
    if (schema.items !== undefined) {
      value.forEach((item, index) => {
        errors.push(...validateSchema(item, schema.items, root, at(path, String(index))));
      });
    }
  }

  if (value !== null && typeof value === "object" && !Array.isArray(value)) {
    for (const key of schema.required ?? []) {
      if (!(key in value)) errors.push(message(path, `missing required property '${key}'`));
    }
    const properties = schema.properties ?? {};
    for (const [key, propertySchema] of Object.entries(properties)) {
      if (key in value) {
        errors.push(...validateSchema(value[key], propertySchema, root, at(path, key)));
      }
    }
    const unknown = Object.keys(value).filter((key) => !(key in properties));
    if (unknown.length > 0) {
      if (schema.additionalProperties === false) {
        for (const key of unknown) {
          errors.push(message(at(path, key), `additional property '${key}' is not allowed`));
        }
      } else if (schema.additionalProperties !== undefined && schema.additionalProperties !== true) {
        for (const key of unknown) {
          errors.push(...validateSchema(value[key], schema.additionalProperties, root, at(path, key)));
        }
      }
    }
  }

  return errors;
}
