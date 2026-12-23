/**
 * AST scan for user-facing English literals that bypass the catalog. Used only
 * by `literal-budget.test.ts`; it is not part of the application bundle.
 */
import ts from 'typescript';

export interface RawLiteral {
  line: number;
  text: string;
}

/** JSX attributes and object properties whose value is shown or read aloud. */
const VISIBLE_NAMES = new Set([
  'accessibilityHint',
  'accessibilityLabel',
  'actionLabel',
  'aria-description',
  'aria-label',
  'aria-roledescription',
  'aria-valuetext',
  'body',
  'buttonLabel',
  'cancelLabel',
  'closeLabel',
  'confirmLabel',
  'description',
  'detail',
  'dialogTitle',
  'emptyHint',
  'emptyTitle',
  'errorMessage',
  'helperText',
  'hint',
  'keywords',
  'label',
  'message',
  'placeholder',
  'reason',
  'subtitle',
  'summary',
  'text',
  'title',
  'tooltip',
]);

/** Calls whose string arguments are shown to the user. */
const VISIBLE_CALLS =
  /(^|\.)(alert|confirm|pushToast|addToast|showToast|toast|announce|announceForAccessibility|set[A-Za-z]*(Error|Message|Notice|Status|Feedback|Warning))$/;

/**
 * Protocol terms, product names and units that stay in English inside every
 * language. A literal made only of these (plus numbers and punctuation) passes.
 */
export const TECHNICAL_TERMS = new Set(
  (
    'MIB MIBs Beacon SNMP SNMPv1 SNMPv2c SNMPv3 OID OIDs IP IPv4 IPv6 UDP TCP TLS SSH HTTP HTTPS ' +
    'FTP FTPS SFTP SCP WebDAV VSIX JSONC WCAG AA CPU API URL URI DNS PEM DER JSON CSV PNG SVG PDF ZIP YAML XML USM VACM PDU BER ASN SMI SMIv1 SMIv2 ' +
    'GET GETNEXT GETBULK SET WALK SUBTREE TRAP INFORM NOTIFICATION MD5 SHA DES AES OIDC SSO ' +
    'Get Next Bulk Walk Set Trap Inform OIDref UDP4 UDP6 v1 v2c v3 ' +
    'Prometheus Grafana Zabbix Docker Electron GitHub Linux Windows macOS Android iOS ' +
    'net snmp sysDescr sysUpTime sysName ms kB MB GB KiB MiB GiB Hz Ctrl Cmd Alt Shift Esc Enter Tab'
  ).split(' '),
);

/** True when the text has a word that a translator would have to translate. */
export function isTranslatable(text: string): boolean {
  const words = text.match(/\p{L}[\p{L}\p{N}'’]*/gu) ?? [];
  if (words.every((word) => TECHNICAL_TERMS.has(word) || word.length < 2)) return false;
  const trimmed = text.trim();
  // Identifiers, paths, MIME types, OIDs and colors are data, not copy.
  if (!/\s/.test(trimmed)) {
    if (/^[a-z0-9]+([._:/@#-][a-z0-9*+]+)+$/i.test(trimmed)) return false;
    if (/^[a-z]+[A-Z][A-Za-z0-9]*$/.test(trimmed)) return false;
    if (/^[#./~$]/.test(trimmed)) return false;
  }
  return true;
}

function nameOf(node: ts.PropertyName | ts.JsxAttributeName): string {
  if (ts.isIdentifier(node) || ts.isStringLiteralLike(node)) return node.text;
  return node.getText();
}

export function scanSource(fileName: string, source: string): RawLiteral[] {
  const file = ts.createSourceFile(
    fileName,
    source,
    ts.ScriptTarget.Latest,
    true,
    fileName.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const found = new Map<number, RawLiteral>();
  const report = (node: ts.Node, text: string) => {
    if (!isTranslatable(text)) return;
    const start = node.getStart(file);
    found.set(start, {
      line: file.getLineAndCharacterOfPosition(start).line + 1,
      text: text.replace(/\s+/g, ' ').trim(),
    });
  };

  /** Reports the literals that can become the value of a visible expression. */
  const collect = (node: ts.Node | undefined): void => {
    if (!node) return;
    if (ts.isStringLiteralLike(node)) report(node, node.text);
    else if (ts.isTemplateExpression(node)) {
      report(
        node,
        [node.head.text, ...node.templateSpans.map((span) => span.literal.text)].join(' … '),
      );
      node.templateSpans.forEach((span) => collect(span.expression));
    } else if (ts.isConditionalExpression(node)) {
      collect(node.whenTrue);
      collect(node.whenFalse);
    } else if (ts.isBinaryExpression(node)) {
      const operator = node.operatorToken.kind;
      if (operator === ts.SyntaxKind.PlusToken) collect(node.left);
      if (
        operator === ts.SyntaxKind.PlusToken ||
        operator === ts.SyntaxKind.BarBarToken ||
        operator === ts.SyntaxKind.QuestionQuestionToken ||
        operator === ts.SyntaxKind.AmpersandAmpersandToken
      ) {
        collect(node.right);
      }
    } else if (ts.isParenthesizedExpression(node) || ts.isAsExpression(node)) {
      collect(node.expression);
    } else if (ts.isArrayLiteralExpression(node)) {
      node.elements.forEach(collect);
    }
  };

  const visit = (node: ts.Node): void => {
    if (ts.isJsxText(node)) {
      report(node, node.text);
    } else if (ts.isJsxAttribute(node) && VISIBLE_NAMES.has(nameOf(node.name))) {
      const value = node.initializer;
      collect(value && ts.isJsxExpression(value) ? value.expression : value);
    } else if (ts.isJsxExpression(node) && !ts.isJsxAttribute(node.parent)) {
      collect(node.expression);
    } else if (ts.isPropertyAssignment(node) && VISIBLE_NAMES.has(nameOf(node.name))) {
      collect(node.initializer);
    } else if (ts.isCallExpression(node) && VISIBLE_CALLS.test(node.expression.getText(file))) {
      node.arguments.forEach(collect);
    } else if (ts.isNewExpression(node) && node.expression.getText(file) === 'Error') {
      // Thrown messages reach toasts and inline error states.
      node.arguments?.forEach(collect);
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return [...found.entries()].sort(([a], [b]) => a - b).map(([, literal]) => literal);
}
