import React from 'react';

const greek: Record<string, string> = {
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', varepsilon: 'ϵ',
  zeta: 'ζ', eta: 'η', theta: 'θ', vartheta: 'ϑ', iota: 'ι', kappa: 'κ',
  lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', pi: 'π', varpi: 'ϖ', rho: 'ρ',
  sigma: 'σ', tau: 'τ', upsilon: 'υ', phi: 'φ', varphi: 'ϕ', chi: 'χ',
  psi: 'ψ', omega: 'ω', Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ',
  Xi: 'Ξ', Pi: 'Π', Sigma: 'Σ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω',
};

const symbols: Record<string, string> = {
  times: '×', cdot: '·', div: '÷', pm: '±', mp: '∓', le: '≤', leq: '≤',
  ge: '≥', geq: '≥', neq: '≠', ne: '≠', approx: '≈', infty: '∞',
  degree: '°', circ: '∘', rightarrow: '→', leftarrow: '←', to: '→',
  sum: '∑', prod: '∏', int: '∫', partial: '∂', nabla: '∇',
  ell: '…', ldots: '…', cdots: '⋯', therefore: '∴', because: '∵',
  in: '∈', notin: '∉', subset: '⊂', subseteq: '⊆', cup: '∪', cap: '∩',
};

function parseMath(source: string): React.ReactNode {
  let key = 0;
  const make = (tag: string, props: Record<string, unknown> = {}, ...children: React.ReactNode[]) =>
    React.createElement(tag, { ...props, key: key++ }, ...children);

  const parseSequence = (input: string): React.ReactNode[] => {
    const result: React.ReactNode[] = [];
    let index = 0;
    const skipSpaces = () => {
      while (index < input.length && /\s/.test(input[index])) index += 1;
    };

    const readGroup = (): React.ReactNode => {
      skipSpaces();
      if (input[index] === '{') {
        index += 1;
        const start = index;
        let depth = 1;
        while (index < input.length && depth > 0) {
          if (input[index] === '{') depth += 1;
          else if (input[index] === '}') depth -= 1;
          if (depth > 0) index += 1;
        }
        const group = input.slice(start, index);
        if (input[index] === '}') index += 1;
        const children = parseSequence(group);
        return children.length === 1 ? children[0] : make('mrow', {}, ...children);
      }
      if (index >= input.length) return make('mrow');
      const character = input[index++];
      return make(/[0-9]/.test(character) ? 'mn' : /[a-z]/i.test(character) ? 'mi' : 'mo', {}, character);
    };

    while (index < input.length) {
      if (input[index] === '}') break;
      if (/\s/.test(input[index])) {
        skipSpaces();
        if (result.length && index < input.length) result.push(make('mspace', { width: '0.22em' }));
        continue;
      }

      let atom: React.ReactNode;
      if (input[index] === '\\') {
        index += 1;
        const command = input.slice(index).match(/^([a-zA-Z]+|.)/)?.[0] || '';
        index += command.length;
        if (command === 'frac' || command === 'dfrac' || command === 'tfrac') {
          atom = make('mfrac', {}, readGroup(), readGroup());
        } else if (command === 'sqrt') {
          skipSpaces();
          if (input[index] === '[') {
            const end = input.indexOf(']', index + 1);
            const degree = input.slice(index + 1, end < 0 ? input.length : end);
            index = end < 0 ? input.length : end + 1;
            atom = make('mroot', {}, readGroup(), make('mn', {}, degree));
          } else {
            atom = make('msqrt', {}, readGroup());
          }
        } else if (command === 'text' || command === 'textrm') {
          const text = readGroup();
          atom = make('mtext', {}, text);
        } else if (['mathrm', 'mathbf', 'mathit'].includes(command)) {
          const mathvariant = command === 'mathrm' ? 'normal' : command === 'mathbf' ? 'bold' : 'italic';
          atom = make('mstyle', { mathvariant }, readGroup());
        } else if (['left', 'right', 'displaystyle', 'limits', 'nolimits'].includes(command)) {
          continue;
        } else if ([',', ':', ';', ' '].includes(command)) {
          atom = make('mspace', { width: command === ',' ? '0.16em' : command === ':' ? '0.22em' : '0.3em' });
        } else {
          const value = greek[command] || symbols[command] || (command === '{' ? '{' : command === '}' ? '}' : command);
          const isFunction = /^(sin|cos|tan|log|ln|lim|max|min)$/.test(command);
          const isOperator = Boolean(symbols[command]) || /^[=<>+\-*/()[\],.]$/.test(value);
          atom = make(isFunction || greek[command] || (!isOperator && /^[a-zA-Z]+$/.test(command)) ? 'mi' : 'mo', {}, value);
        }
      } else if (input[index] === '{') {
        atom = readGroup();
      } else {
        const character = input[index++];
        if (/[0-9]/.test(character)) {
          let value = character;
          while (index < input.length && /[0-9.,]/.test(input[index])) value += input[index++];
          atom = make('mn', {}, value);
        } else if (/[a-z]/i.test(character)) {
          let value = character;
          while (index < input.length && /[a-z]/i.test(input[index])) value += input[index++];
          atom = make('mi', {}, value);
        } else {
          atom = make('mo', {}, character);
        }
      }

      let subscript: React.ReactNode | null = null;
      let superscript: React.ReactNode | null = null;
      while (index < input.length && (input[index] === '_' || input[index] === '^')) {
        const marker = input[index++];
        const value = readGroup();
        if (marker === '_') subscript = value;
        else superscript = value;
      }
      if (subscript && superscript) atom = make('msubsup', {}, atom, subscript, superscript);
      else if (subscript) atom = make('msub', {}, atom, subscript);
      else if (superscript) atom = make('msup', {}, atom, superscript);
      result.push(atom);
    }
    return result;
  };

  const children = parseSequence(source);
  return children.length === 1 ? children[0] : React.createElement('mrow', null, ...children);
}

const mathPattern = /\\\[([\s\S]*?)\\\]|\\\(([\s\S]*?)\\\)|\$\$([\s\S]*?)\$\$|(?<!\\)\$([^$\n]+)\$/g;

function plainTextNodes(text: string, keyPrefix: string): React.ReactNode[] {
  return text.split('\n').flatMap((line, index) => [
    ...(index ? [<br key={keyPrefix + '-br-' + index} />] : []),
    ...(line ? [<React.Fragment key={keyPrefix + '-text-' + index}>{line}</React.Fragment>] : []),
  ]);
}

export default function MathText({ children, className = '' }: { children: string; className?: string }) {
  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  mathPattern.lastIndex = 0;
  while ((match = mathPattern.exec(children)) !== null) {
    if (match.index > lastIndex) nodes.push(...plainTextNodes(children.slice(lastIndex, match.index), 'plain-' + lastIndex));
    const expression = match[1] ?? match[2] ?? match[3] ?? match[4] ?? '';
    const isDisplay = match[1] !== undefined || match[3] !== undefined;
    const singleDollarExpression = match[4] !== undefined;
    const looksLikeMath = /[\\^_=+*/<>]|\\[a-zA-Z]+/.test(expression) || /^[a-zA-Z]$/.test(expression);
    if (singleDollarExpression && !looksLikeMath) {
      nodes.push(...plainTextNodes(match[0], 'plain-dollar-' + match.index));
      lastIndex = match.index + match[0].length;
      continue;
    }
    nodes.push(
      <span key={'math-' + match.index} className={'math-expression ' + (isDisplay ? 'math-expression--display' : '')}>
        {React.createElement('math', { xmlns: 'http://www.w3.org/1998/Math/MathML', display: isDisplay ? 'block' : 'inline' }, parseMath(expression))}
      </span>,
    );
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < children.length || nodes.length === 0) {
    nodes.push(...plainTextNodes(children.slice(lastIndex), 'plain-' + lastIndex));
  }

  return <span className={className}>{nodes}</span>;
}
