import type { AutomationAction } from '../api/engine-api';

export type AutomationTemplateContext = Record<string, unknown>;

const ALLOWED_ROOTS = new Set(['trap', 'watch']);
const TOKEN = /\{\{\s*([A-Za-z][A-Za-z0-9]*(?:\.[A-Za-z][A-Za-z0-9]*)*)\s*\}\}/g;

function valueAt(context: AutomationTemplateContext, path: string): string {
  const parts = path.split('.');
  if (!ALLOWED_ROOTS.has(parts[0]!)) throw new Error(`Unsupported automation field: ${path}`);
  let value: unknown = context;
  for (const part of parts) {
    if (!value || typeof value !== 'object' || !(part in value)) {
      throw new Error(`Missing automation field: ${path}`);
    }
    value = (value as Record<string, unknown>)[part];
  }
  if (value === null || value === undefined) throw new Error(`Missing automation field: ${path}`);
  if (typeof value === 'object') throw new Error(`Automation field must be scalar: ${path}`);
  return String(value);
}

export function validateTemplate(template: string): string[] {
  const fields: string[] = [];
  let cursor = 0;
  for (const match of template.matchAll(TOKEN)) {
    const before = template.slice(cursor, match.index ?? cursor);
    if (before.includes('{{') || before.includes('}}')) throw new Error('Malformed automation template.');
    const field = match[1]!;
    if (!ALLOWED_ROOTS.has(field.split('.')[0]!)) throw new Error(`Unsupported automation field: ${field}`);
    fields.push(field);
    cursor = (match.index ?? cursor) + match[0].length;
  }
  if (template.slice(cursor).includes('{{') || template.slice(cursor).includes('}}')) {
    throw new Error('Malformed automation template.');
  }
  return fields;
}

/** Renders user copy as data; no HTML or shell syntax is interpreted. */
export function renderTemplate(template: string, context: AutomationTemplateContext): string {
  validateTemplate(template);
  return template.replace(TOKEN, (_match, field: string) => valueAt(context, field));
}

export function renderAction(
  action: AutomationAction,
  context: AutomationTemplateContext,
): Record<string, unknown> {
  if (action.enabled === false) throw new Error(`Automation action is disabled: ${action.id}`);
  switch (action.kind) {
    case 'notify':
      return {
        kind: action.kind,
        title: renderTemplate(action.titleTemplate, context),
        body: renderTemplate(action.bodyTemplate, context),
      };
    case 'email':
      return {
        kind: action.kind,
        profileId: action.profileId,
        to: action.to.map((address) => renderTemplate(address, context)),
        subject: renderTemplate(action.subjectTemplate, context),
        body: renderTemplate(action.bodyTemplate, context),
      };
    case 'command':
      return {
        kind: action.kind,
        templateId: action.templateId,
        arguments: Object.fromEntries(
          Object.entries(action.arguments).map(([key, value]) => [key, renderTemplate(value, context)]),
        ),
      };
    case 'shell':
      return {
        kind: action.kind,
        scriptId: action.scriptId,
        environment: Object.fromEntries(
          Object.entries(action.arguments).map(([key, value]) => [key, renderTemplate(value, context)]),
        ),
      };
    case 'sound':
      return { kind: action.kind, soundId: action.soundId, repeat: action.repeat };
    case 'forward-trap':
      return { kind: action.kind, agentId: action.agentId, mode: action.mode };
  }
}
