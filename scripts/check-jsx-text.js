// Fails on `{text && <X/>}` outside <Text>: an empty string or 0 becomes a stray text node, which
// breaks the screen. `node scripts/check-jsx-text.js --fix` adds the missing `!!`.
const ts = require(process.cwd() + '/node_modules/typescript');
const cfg = ts.parseJsonConfigFileContent(ts.readConfigFile('tsconfig.json', ts.sys.readFile).config, ts.sys, '.');
const program = ts.createProgram(cfg.fileNames, cfg.options);
const checker = program.getTypeChecker();
const risky = t => (t.isUnion() ? t.types : [t]).some(x => x.flags & (ts.TypeFlags.String | ts.TypeFlags.Number | ts.TypeFlags.Any)
  || (x.isStringLiteral() && x.value === '') || (x.isNumberLiteral() && x.value === 0));
// Left operands of an && chain: each can be what the expression evaluates to.
const leftovers = e => ts.isParenthesizedExpression(e) ? leftovers(e.expression)
  : ts.isBinaryExpression(e) && e.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken ? [...leftovers(e.left), ...leftovers(e.right)] : [e];
let n = 0; const edits = {};
for (const sf of program.getSourceFiles()) {
  if (!sf.fileName.endsWith('.tsx') || /node_modules|\/tests\//.test(sf.fileName)) continue;
  (function visit(node) {
    if (ts.isJsxExpression(node) && node.expression && (ts.isJsxElement(node.parent) || ts.isJsxFragment(node.parent))) {
      const tag = ts.isJsxElement(node.parent) ? node.parent.openingElement.tagName.getText() : '<>';
      let e = node.expression;
      if (!/^(Text|Animated\.Text|Muted|Body|Heading|Link|title|text)$/.test(tag) && ts.isBinaryExpression(e) && e.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken) {
        const parts = leftovers(e).slice(0, -1);
        const bad = parts.filter(p => risky(checker.getTypeAtLocation(p)));
        if (bad.length && process.argv[2] === '--fix') for (const b of bad) { const a = b.getStart(), z = b.getEnd(); (edits[sf.fileName] ||= []).push(ts.isBinaryExpression(b) ? [z, ')'] : [a, ''], [a, ts.isBinaryExpression(b) ? '!!(' : '!!']); }
        if (bad.length) { n++; const l = sf.getLineAndCharacterOfPosition(node.pos).line + 1;
          console.log(`${sf.fileName.replace(process.cwd() + '/', '')}:${l} <${tag}> ${bad.map(b => b.getText()).join(', ')}`); }
      }
    }
    ts.forEachChild(node, visit);
  })(sf);
}
console.log(n, 'found');
for (const [file, list] of Object.entries(edits)) {
  let text = require('fs').readFileSync(file, 'utf8');
  for (const [at, add] of list.sort((a, b) => b[0] - a[0])) text = text.slice(0, at) + add + text.slice(at);
  require('fs').writeFileSync(file, text);
}
process.exitCode = n && process.argv[2] !== '--fix' ? 1 : 0;
