/**
 * AAROS Working Workflow Prototype Engine
 * Validates record specifications, record field values, adjacent transitions, and fixture checks.
 */

export function prototypeSpec(input) {
  if (!input || typeof input !== "object") {
    throw new Error("The prototype needs a workflow specification.");
  }
  const clean = (value, limit = 160) => (typeof value === "string" ? value.trim().slice(0, limit) : "");
  const name = clean(input.name, 90);
  const purpose = clean(input.purpose, 400);
  const record = clean(input.record, 40);
  const fields = Array.isArray(input.fields)
    ? input.fields.slice(0, 7).map((field) => ({
        label: clean(field?.label, 50),
        required: field?.required === true,
        type: ["text", "number", "date"].includes(field?.type) ? field.type : "text"
      }))
    : [];
  const statuses = Array.isArray(input.statuses)
    ? input.statuses.slice(0, 6).map((status) => clean(status, 45))
    : [];

  if (
    !name ||
    !purpose ||
    !record ||
    fields.length < 2 ||
    fields.some((field) => !field.label) ||
    !fields.some((field) => field.required) ||
    new Set(fields.map((field) => field.label.toLowerCase())).size !== fields.length ||
    statuses.length < 2 ||
    statuses.some((status) => !status) ||
    new Set(statuses.map((status) => status.toLowerCase())).size !== statuses.length
  ) {
    throw new Error("Use two or more uniquely named fields and statuses. At least one field is required.");
  }
  return { name, purpose, record, fields, statuses };
}

export function prototypeValues(spec, raw) {
  if (!Array.isArray(raw) || raw.length !== spec.fields.length) {
    throw new Error("Complete the fields for this record.");
  }
  return spec.fields.map((field, index) => {
    const value = typeof raw[index] === "string" ? raw[index].trim() : "";
    if (field.required && !value) throw new Error(`${field.label} is required.`);
    if (value.length > 500) throw new Error(`${field.label} must be 500 characters or fewer.`);
    if (value && field.type === "number" && !Number.isFinite(Number(value))) {
      throw new Error(`${field.label} requires a number.`);
    }
    if (value && field.type === "date") {
      const date = new Date(value + "T00:00:00Z");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(date.valueOf()) || date.toISOString().slice(0, 10) !== value) {
        throw new Error(`${field.label} requires a date.`);
      }
    }
    return value;
  });
}

export function prototypeNext(spec, from, to) {
  if (
    !Number.isInteger(from) ||
    !Number.isInteger(to) ||
    to < 0 ||
    to >= spec.statuses.length ||
    Math.abs(to - from) !== 1
  ) {
    throw new Error("Move the record one status at a time.");
  }
  return to;
}

export function verifyPrototype(spec) {
  const examples = { text: "Fixture entry", number: "1", date: "2026-12-12" };
  const sample = spec.fields.map((field) => examples[field.type]);
  const missing = sample.map((value, index) => (spec.fields[index].required ? "" : value));
  let rejected = false;
  try {
    prototypeValues(spec, missing);
  } catch {
    rejected = true;
  }
  const passed = prototypeValues(spec, sample);
  if (
    !rejected ||
    passed.length !== spec.fields.length ||
    prototypeNext(spec, 0, 1) !== 1 ||
    prototypeNext(spec, 1, 0) !== 0
  ) {
    throw new Error("The prototype failed its fixture checks.");
  }
  return [
    { check: "Required input", observed: "An incomplete record was rejected." },
    { check: "Valid input", observed: `A completed fixture was accepted in ${spec.statuses[0]}.` },
    {
      check: "Workflow transition",
      observed: `The fixture moved to ${spec.statuses[1]} and back to ${spec.statuses[0]}.`
    }
  ];
}
