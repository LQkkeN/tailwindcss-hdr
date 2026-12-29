// Each rule with declarations as its full selector and the at-rules around it, outermost first.
export function rules(css) {
  const found = [];
  visit(parse(css), { selector: '', atRules: [] }, found);
  return found;
}

// One spelling for nested and minified output; keeps the space that makes `.a :hover` a descendant.
export function tidy(text) {
  return text
    .replace(/\s+/g, ' ')
    .replace(/ ?([(,>]) ?/g, '$1')
    .replace(/\) (?=[a-z])/gi, ')')
    .replace(/: /g, ':')
    .replace(/(?<![\w.])0\.(?=\d)/g, '.')
    .trim();
}

function parse(css) {
  const root = block('');
  const open = [root];
  let text = '';
  let quote = null;
  let depth = 0;
  for (let index = 0; index < css.length; index++) {
    const char = css[index];
    if (char === '\\') {
      text += char + css[++index];
      continue;
    }
    if (quote) {
      if (char === quote) quote = null;
    } else if (char === '"' || char === "'") {
      quote = char;
    } else if (char === '/' && css[index + 1] === '*') {
      const end = css.indexOf('*/', index + 2);
      index = end < 0 ? css.length : end + 1;
      continue;
    } else if (char === '(') {
      depth++;
    } else if (char === ')') {
      depth--;
    } else if (depth === 0 && char === '{') {
      const child = block(tidy(text));
      open.at(-1).children.push(child);
      open.push(child);
      text = '';
      continue;
    } else if (depth === 0 && (char === ';' || char === '}')) {
      addDeclaration(open.at(-1), text);
      if (char === '}') open.pop();
      text = '';
      continue;
    }
    text += char;
  }
  return root;
}

function block(prelude) {
  return { prelude, children: [], declarations: {} };
}

function addDeclaration(target, text) {
  const colon = text.indexOf(':');
  if (colon < 0 || text.trim().startsWith('@')) return;
  target.declarations[text.slice(0, colon).trim()] = tidy(text.slice(colon + 1));
}

function visit(node, context, found) {
  if (Object.keys(node.declarations).length) {
    found.push({ ...context, declarations: node.declarations });
  }
  for (const child of node.children) {
    const { prelude } = child;
    // Layers order rules but gate nothing.
    if (prelude.startsWith('@layer')) visit(child, context, found);
    else if (prelude.startsWith('@')) {
      visit(child, { ...context, atRules: [...context.atRules, prelude] }, found);
    } else visit(child, { ...context, selector: nest(context.selector, prelude) }, found);
  }
}

function nest(parent, selector) {
  if (!parent) return selector;
  return selector.includes('&') ? selector.replaceAll('&', parent) : `${parent} ${selector}`;
}
