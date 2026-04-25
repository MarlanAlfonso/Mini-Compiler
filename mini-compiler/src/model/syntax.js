// src/model/syntax.js

export function syntaxAnalyze(code) {
  try {
    // First, we need to tokenize
    const tokenResult = tokenize(code);
    
    if (tokenResult.errors && tokenResult.errors.length > 0) {
      return {
        success: false,
        message: 'Syntax analysis failed (tokenization errors)',
        errors: tokenResult.errors,
        ast: null
      };
    }

    if (!tokenResult.tokens || tokenResult.tokens.length === 0) {
      return {
        success: false,
        message: 'No tokens found',
        errors: ['Empty or invalid input'],
        ast: null
      };
    }

    const parser = new Parser(tokenResult.tokens);
    const ast = parser.parse();

    if (parser.errors.length > 0) {
      return {
        success: false,
        message: 'Syntax analysis failed',
        errors: parser.errors,
        ast: ast
      };
    }

    return {
      success: true,
      message: 'Syntax analysis passed',
      ast: ast,
      output: JSON.stringify(ast, null, 2)
    };

  } catch (error) {
    return {
      success: false,
      message: 'Syntax analysis error',
      errors: [error.message],
      ast: null
    };
  }
}

// Improved tokenizer
function tokenize(code) {
  const tokens = [];
  const errors = [];
  let i = 0;
  let line = 1;

  while (i < code.length) {
    const char = code[i];

    // Skip whitespace
    if (/\s/.test(char)) {
      if (char === '\n') line++;
      i++;
      continue;
    }

    // Single-line comment
    if (char === '/' && code[i + 1] === '/') {
      while (i < code.length && code[i] !== '\n') i++;
      continue;
    }

    // Multi-line comment
    if (char === '/' && code[i + 1] === '*') {
      i += 2;
      while (i < code.length && !(code[i] === '*' && code[i + 1] === '/')) {
        if (code[i] === '\n') line++;
        i++;
      }
      i += 2;
      continue;
    }

    // String literal
    if (char === '"') {
      let str = '"';
      i++;
      while (i < code.length && code[i] !== '"') {
        if (code[i] === '\\' && i + 1 < code.length) {
          str += code[i] + code[i + 1];
          i += 2;
        } else {
          str += code[i];
          i++;
        }
      }
      if (i < code.length) str += code[i++];
      tokens.push({ value: str, line });
      continue;
    }

    // Character literal
    if (char === "'") {
      let ch = "'";
      i++;
      if (i < code.length) {
        if (code[i] === '\\' && i + 1 < code.length) {
          ch += code[i] + code[i + 1];
          i += 2;
        } else {
          ch += code[i++];
        }
      }
      if (i < code.length && code[i] === "'") {
        ch += code[i++];
      }
      tokens.push({ value: ch, line });
      continue;
    }

    // Numbers
    if (/\d/.test(char)) {
      let num = '';
      while (i < code.length && /[\d.fFdDlL]/.test(code[i])) {
        num += code[i++];
      }
      tokens.push({ value: num, line });
      continue;
    }

    // Identifiers and keywords
    if (/[a-zA-Z_$]/.test(char)) {
      let id = '';
      while (i < code.length && /[a-zA-Z0-9_$]/.test(code[i])) {
        id += code[i++];
      }
      tokens.push({ value: id, line });
      continue;
    }

    // Multi-character operators
    const twoChar = code.substr(i, 2);
    if (['==', '!=', '<=', '>=', '&&', '||', '++', '--', '+=', '-=', '*=', '/=', '<<', '>>'].includes(twoChar)) {
      tokens.push({ value: twoChar, line });
      i += 2;
      continue;
    }

    // Three-character operators
    const threeChar = code.substr(i, 3);
    if (threeChar === '>>>') {
      tokens.push({ value: threeChar, line });
      i += 3;
      continue;
    }

    // Single-character operators and separators
    if ('+-*/%=<>!&|^~?:;,.()\{\}[]'.includes(char)) {
      tokens.push({ value: char, line });
      i++;
      continue;
    }

    // Unknown character
    errors.push(`Line ${line}: Unknown character '${char}'`);
    i++;
  }

  return { tokens, errors };
}

class Parser {
  constructor(tokens) {
    this.tokens = tokens; //token array from lexical analysis
    this.pos = 0; //current position
    this.errors = []; //Collected syntax errors
    this.maxIterations = 10000; // Safety limit (to prevent infinite loops - the system was crashing)
    this.iterationCount = 0;
  }

  checkIterationLimit() {
    this.iterationCount++;
    if (this.iterationCount > this.maxIterations) {
      throw new Error('Parser iteration limit exceeded - possible infinite loop');
    }
  }

  currentToken() {
    return this.tokens[this.pos];
  }

  peek(offset = 1) {
    return this.tokens[this.pos + offset];
  }

  advance() {
    if (this.pos < this.tokens.length) {
      this.pos++;
    }
  }

  // Matching methods
  //Must match, error if not 
  expect(value) {
    const token = this.currentToken();
    if (!token) {
      this.errors.push(`Expected '${value}' but reached end of input`);
      return false;
    }
    if (token.value !== value) {
      this.errors.push(`Line ${token.line}: Expected '${value}' but found '${token.value}'`);
      return false;
    }
    this.advance();
    return true;
  }

  //Try to match, return true/false
  match(value) {
    const token = this.currentToken();
    if (token && token.value === value) {
      this.advance();
      return true;
    }
    return false;
  }

  parse() {
    const ast = {
      type: 'Program',
      body: []
    };

    while (this.pos < this.tokens.length) {
      this.checkIterationLimit();
      
      try {
        const node = this.parseTopLevel();
        if (node) {
          ast.body.push(node);
        } else {
          // If we can't parse anything, advance to avoid infinite loop
          if (this.pos < this.tokens.length) {
            this.advance();
          }
        }
      } catch (error) {
        this.errors.push(error.message);
        // Skip to recovery point
        while (this.pos < this.tokens.length) {
          const token = this.currentToken();
          if (token && (token.value === ';' || token.value === '}')) {
            this.advance();
            break;
          }
          this.advance();
        }
      }
    }

    return ast;
  }

  parseTopLevel() {
    const token = this.currentToken();
    if (!token) return null;

    // Skip modifiers
    if (['public', 'private', 'protected', 'static', 'final'].includes(token.value)) {
      this.advance();
      return this.parseTopLevel();
    }

    // Class declaration
    if (token.value === 'class') {
      return this.parseClassDeclaration();
    }

    // Method or variable declaration
    if (this.isType(token.value)) {
      return this.parseDeclaration();
    }

    // Assignment
    if (this.isIdentifier(token.value)) {
      const next = this.peek();
      if (next && next.value === '=') {
        return this.parseAssignment();
      }
    }

    // Control structures
    if (token.value === 'if') return this.parseIfStatement();
    if (token.value === 'while') return this.parseWhileStatement();
    if (token.value === 'for') return this.parseForStatement();
    if (token.value === 'return') return this.parseReturnStatement();

    // Unknown - skip
    return null;
  }

  isType(value) {
    return ['int', 'double', 'float', 'boolean', 'char', 'String', 'void', 'byte', 'short', 'long'].includes(value);
  }

  isIdentifier(value) {
    return /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(value);
  }

  isArrayType(type) {
    return type && type.endsWith('[]');
  }

  parseClassDeclaration() {
    const line = this.currentToken().line;
    this.expect('class');
    
    const nameToken = this.currentToken();
    if (!nameToken) throw new Error('Expected class name');
    
    const name = nameToken.value;
    this.advance();

    this.expect('{');

    const body = [];
    let bracketCount = 1;
    
    while (this.currentToken() && bracketCount > 0) {
      this.checkIterationLimit();
      
      const token = this.currentToken();
      if (token.value === '{') {
        bracketCount++;
      } else if (token.value === '}') {
        bracketCount--;
        if (bracketCount === 0) break;
      }

      const member = this.parseTopLevel();
      if (member) body.push(member);
      
      // Safety check
      const currentPos = this.pos;
      if (member === null) {
        this.advance(); // Ensure we move forward
      }
    }

    this.expect('}');

    return {
      type: 'ClassDeclaration',
      name,
      body,
      line
    };
  }

  parseDeclaration() {
    const typeToken = this.currentToken();
    const varType = typeToken.value;
    const line = typeToken.line;
    this.advance();

    // Check for array brackets []
    let isArray = false;
    if (this.currentToken() && this.currentToken().value === '[') {
      this.advance();
      this.expect(']');
      isArray = true;
    }

    const nameToken = this.currentToken();
    if (!nameToken) throw new Error('Expected identifier');
    
    const name = nameToken.value;
    this.advance();

    // Method declaration
    if (this.match('(')) {
      return this.parseMethodDeclaration(isArray ? varType + '[]' : varType, name, line);
    }

    // Variable declaration
    const node = {
      type: 'VarDecl',
      varType: isArray ? varType + '[]' : varType,
      id: name,
      line,
      init: null
    };

    // Check for array brackets after identifier (alternate syntax: int x[])
    if (this.currentToken() && this.currentToken().value === '[') {
      this.advance();
      this.expect(']');
      node.varType = varType + '[]';
    }

    if (this.match('=')) {
      node.init = this.parseExpression();
    }

    this.expect(';');
    return node;
  }

  parseMethodDeclaration(returnType, name, line) {
    const params = [];

    while (this.currentToken() && this.currentToken().value !== ')') {
      this.checkIterationLimit();
      
      const paramType = this.currentToken().value;
      this.advance();
      
      // Check for array brackets []
      let isArray = false;
      if (this.currentToken() && this.currentToken().value === '[') {
        this.advance();
        this.expect(']');
        isArray = true;
      }
      
      const paramName = this.currentToken().value;
      this.advance();
      
      params.push({ 
        type: isArray ? paramType + '[]' : paramType, 
        name: paramName 
      });

      if (!this.match(',')) break;
    }

    this.expect(')');
    this.expect('{');

    const body = [];
    while (this.currentToken() && this.currentToken().value !== '}') {
      this.checkIterationLimit();
      
      const stmt = this.parseStatement();
      if (stmt) {
        body.push(stmt);
      } else {
        // Safety: if we can't parse, advance
        this.advance();
      }
    }

    this.expect('}');

    return {
      type: 'MethodDeclaration',
      returnType,
      name,
      params,
      body,
      line
    };
  }

  parseStatement() {
    const token = this.currentToken();
    if (!token) return null;

    if (token.value === 'if') return this.parseIfStatement();
    if (token.value === 'while') return this.parseWhileStatement();
    if (token.value === 'for') return this.parseForStatement();
    if (token.value === 'return') return this.parseReturnStatement();
    if (this.isType(token.value)) return this.parseDeclaration();
    
    const next = this.peek();
    if (next && next.value === '=') {
      return this.parseAssignment();
    }

    // Expression statement (method calls, etc.)
    const expr = this.parseExpression();
    this.expect(';');
    return { type: 'ExprStmt', expr, line: token.line };
  }

  parseIfStatement() {
    const line = this.currentToken().line;
    this.expect('if');
    this.expect('(');
    const condition = this.parseExpression();
    this.expect(')');

    const consequent = this.parseBlockOrStatement();
    let alternate = null;

    if (this.match('else')) {
      alternate = this.parseBlockOrStatement();
    }

    return { type: 'IfStatement', condition, consequent, alternate, line };
  }

  parseWhileStatement() {
    const line = this.currentToken().line;
    this.expect('while');
    this.expect('(');
    const condition = this.parseExpression();
    this.expect(')');
    const body = this.parseBlockOrStatement();

    return { type: 'WhileStatement', condition, body, line };
  }

  parseForStatement() {
    const line = this.currentToken().line;
    this.expect('for');
    this.expect('(');

    const init = this.parseStatement();
    const condition = this.parseExpression();
    this.expect(';');
    const update = this.parseExpression();
    
    this.expect(')');
    const body = this.parseBlockOrStatement();

    return { type: 'ForStatement', init, condition, update, body, line };
  }

  parseReturnStatement() {
    const line = this.currentToken().line;
    this.expect('return');
    
    let value = null;
    if (this.currentToken() && this.currentToken().value !== ';') {
      value = this.parseExpression();
    }
    
    this.expect(';');
    return { type: 'ReturnStatement', value, line };
  }

  parseAssignment() {
    const id = this.currentToken().value;
    const line = this.currentToken().line;
    this.advance();
    this.expect('=');
    const expr = this.parseExpression();
    this.expect(';');

    return { type: 'Assignment', id, expr, line };
  }

  parseBlockOrStatement() {
    if (this.match('{')) {
      const statements = [];
      while (this.currentToken() && this.currentToken().value !== '}') {
        this.checkIterationLimit();
        
        const stmt = this.parseStatement();
        if (stmt) {
          statements.push(stmt);
        } else {
          this.advance(); // Safety
        }
      }
      this.expect('}');
      return { type: 'Block', statements };
    } else {
      return this.parseStatement();
    }
  }

  parseExpression() {
    return this.parseLogicalOr();
  }

  parseLogicalOr() {
    let left = this.parseLogicalAnd();

    while (this.currentToken() && this.currentToken().value === '||') {
      this.checkIterationLimit();
      this.advance();
      const right = this.parseLogicalAnd();
      left = { type: 'BinaryExpr', op: '||', left, right };
    }

    return left;
  }

  parseLogicalAnd() {
    let left = this.parseEquality();

    while (this.currentToken() && this.currentToken().value === '&&') {
      this.checkIterationLimit();
      this.advance();
      const right = this.parseEquality();
      left = { type: 'BinaryExpr', op: '&&', left, right };
    }

    return left;
  }

  parseEquality() {
    let left = this.parseRelational();

    while (this.currentToken() && ['==', '!='].includes(this.currentToken().value)) {
      this.checkIterationLimit();
      const op = this.currentToken().value;
      this.advance();
      const right = this.parseRelational();
      left = { type: 'BinaryExpr', op, left, right };
    }

    return left;
  }

  parseRelational() {
    let left = this.parseAdditive();

    while (this.currentToken() && ['<', '>', '<=', '>='].includes(this.currentToken().value)) {
      this.checkIterationLimit();
      const op = this.currentToken().value;
      this.advance();
      const right = this.parseAdditive();
      left = { type: 'BinaryExpr', op, left, right };
    }

    return left;
  }

  parseAdditive() {
    let left = this.parseMultiplicative();

    while (this.currentToken() && ['+', '-'].includes(this.currentToken().value)) {
      this.checkIterationLimit();
      const op = this.currentToken().value;
      this.advance();
      const right = this.parseMultiplicative();
      left = { type: 'BinaryExpr', op, left, right };
    }

    return left;
  }

  parseMultiplicative() {
    let left = this.parseUnary();

    while (this.currentToken() && ['*', '/', '%'].includes(this.currentToken().value)) {
      this.checkIterationLimit();
      const op = this.currentToken().value;
      this.advance();
      const right = this.parseUnary();
      left = { type: 'BinaryExpr', op, left, right };
    }

    return left;
  }

  parseUnary() {
    const token = this.currentToken();
    
    if (token && ['!', '-', '++', '--'].includes(token.value)) {
      const op = token.value;
      this.advance();
      const expr = this.parseUnary();
      return { type: 'UnaryExpr', op, expr };
    }

    return this.parsePrimary();
  }

  parsePrimary() {
    const token = this.currentToken();
    if (!token) {
      throw new Error('Unexpected end of expression');
    }

    // Parentheses
    if (token.value === '(') {
      this.advance();
      const expr = this.parseExpression();
      this.expect(')');
      return expr;
    }

    // Literals
    if (/^\d/.test(token.value)) {
      this.advance();
      const num = parseFloat(token.value);
      return {
        type: 'Literal',
        value: num,
        valueType: token.value.includes('.') ? 'double' : 'int'
      };
    }

    if (token.value.startsWith('"')) {
      this.advance();
      return { type: 'Literal', value: token.value, valueType: 'String' };
    }

    if (token.value.startsWith("'")) {
      this.advance();
      return { type: 'Literal', value: token.value, valueType: 'char' };
    }

    if (token.value === 'true' || token.value === 'false') {
      this.advance();
      return { type: 'Literal', value: token.value === 'true', valueType: 'boolean' };
    }

    if (token.value === 'null') {
      this.advance();
      return { type: 'Literal', value: null, valueType: 'null' };
    }

    // Identifier or method call
    if (this.isIdentifier(token.value)) {
      let expr = { type: 'Identifier', name: token.value };
      this.advance();

      // Handle member access (e.g., System.out.println)
      while (this.currentToken() && this.currentToken().value === '.') {
        this.advance();
        const memberToken = this.currentToken();
        if (!memberToken) break;
        
        expr = {
          type: 'MemberAccess',
          object: expr,
          member: memberToken.value
        };
        this.advance();
      }

      // Handle method call
      if (this.currentToken() && this.currentToken().value === '(') {
        this.advance();
        const args = [];
        
        while (this.currentToken() && this.currentToken().value !== ')') {
          this.checkIterationLimit();
          args.push(this.parseExpression());
          if (!this.match(',')) break;
        }
        
        this.expect(')');
        
        return {
          type: 'CallExpr',
          callee: expr,
          arguments: args
        };
      }

      return expr;
    }

    throw new Error(`Line ${token.line}: Unexpected token '${token.value}'`);
  }
}