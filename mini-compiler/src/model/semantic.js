// src/model/semantic.js

export function semanticAnalyze(ast) {
  try {
    if (!ast || ast.type !== "Program" || !Array.isArray(ast.body)) {
      return { 
        error: "Invalid AST: expected Program node with body array",
        success: false,
        message: 'Semantic analysis error'
      };
    }

    const analyzer = new SemanticAnalyzer();
    const result = analyzer.analyze(ast);

    return result;

  } catch (ex) {
    return { 
      error: `Semantic analyzer crashed: ${ex.message}`,
      success: false,
      message: 'Semantic analysis error'
    };
  }
}

class SemanticAnalyzer {
  constructor() {
    this.globalScope = new Scope(null, 'global');
    this.currentScope = this.globalScope;
    this.messages = [];
    this.symbolTable = [];
  }

  analyze(ast) {
    // Traverse AST
    this.traverseProgram(ast);

    // Collect all symbols
    this.collectSymbols(this.globalScope);

    const errors = this.messages.filter(m => m.kind === 'error');

    if (errors.length > 0) {
      return {
        error: null,
        info: { symbols: this.symbolTable, messages: this.messages },
        ok: false,
        success: false,
        message: 'Semantic analysis failed'
      };
    }

    return {
      error: null,
      info: { symbols: this.symbolTable, messages: this.messages },
      ok: true,
      success: true,
      message: 'Semantic analysis passed'
    };
  }

  addError(message, line) {
    const text = line ? `Line ${line}: ${message}` : message;
    this.messages.push({ kind: 'error', text, line: line || null });
  }

  addInfo(message, line) {
    this.messages.push({ 
      kind: 'info', 
      text: line ? `Line ${line}: ${message}` : message, 
      line: line || null 
    });
  }

  addWarning(message, line) {
    this.messages.push({ 
      kind: 'warning', 
      text: line ? `Line ${line}: ${message}` : message, 
      line: line || null 
    });
  }

  collectSymbols(scope, path = '') {
    for (const [name, symbol] of scope.symbols.entries()) {
      this.symbolTable.push({
        name,
        type: symbol.type,
        declaredAt: symbol.line,
        scope: path || 'global',
        kind: symbol.kind || 'variable'
      });
    }

    // Recursively collect from child scopes
    for (const [name, childScope] of scope.children.entries()) {
      this.collectSymbols(childScope, path ? `${path}.${name}` : name);
    }
  }

  traverseProgram(node) {
    for (const stmt of node.body) {
      this.traverseNode(stmt);
    }
  }

  traverseNode(node) {
    if (!node || !node.type) return null;

    switch (node.type) {
      case 'ClassDeclaration':
        return this.handleClassDeclaration(node);
      case 'MethodDeclaration':
        return this.handleMethodDeclaration(node);
      case 'VarDecl':
        return this.handleVarDecl(node);
      case 'Assignment':
        return this.handleAssignment(node);
      case 'IfStatement':
        return this.handleIfStatement(node);
      case 'WhileStatement':
        return this.handleWhileStatement(node);
      case 'ForStatement':
        return this.handleForStatement(node);
      case 'ReturnStatement':
        return this.handleReturnStatement(node);
      case 'ExprStmt':
        return this.evaluateExpression(node.expr);
      case 'Block':
        return this.handleBlock(node);
      case 'CallExpr':
        return this.evaluateExpression(node);
      case 'MemberAccess':
        return this.evaluateExpression(node);
      default:
        return null;
    }
  }

  handleClassDeclaration(node) {
    const className = node.name;
    const line = node.line;

    // Check if class already declared
    if (this.currentScope.lookup(className)) {
      this.addError(`Duplicate class declaration '${className}'`, line);
      return null;
    }

    // Add class to symbol table
    this.currentScope.define(className, 'class', line, 'class');
    this.addInfo(`Class '${className}' declared`, line);

    // Create new scope for class
    const classScope = new Scope(this.currentScope, className);
    this.currentScope.children.set(className, classScope);
    this.currentScope = classScope;

    // Process class body
    for (const member of node.body) {
      this.traverseNode(member);
    }

    // Exit class scope
    this.currentScope = this.currentScope.parent;

    return 'class';
  }

  handleMethodDeclaration(node) {
    const methodName = node.name;
    const returnType = node.returnType;
    const line = node.line;

    // Check if method already declared in current scope
    if (this.currentScope.symbols.has(methodName)) {
      this.addError(`Duplicate method declaration '${methodName}'`, line);
    } else {
      this.currentScope.define(methodName, returnType, line, 'method');
      this.addInfo(`Method '${methodName}' declared with return type '${returnType}'`, line);
    }

    // Create new scope for method
    const methodScope = new Scope(this.currentScope, methodName);
    this.currentScope.children.set(methodName, methodScope);
    this.currentScope = methodScope;

    // Add parameters to method scope
    for (const param of node.params) {
      if (this.currentScope.symbols.has(param.name)) {
        this.addError(`Duplicate parameter name '${param.name}'`, line);
      } else {
        this.currentScope.define(param.name, param.type, line, 'parameter');
        this.addInfo(`Parameter '${param.name}' of type '${param.type}' declared`, line);
      }
    }

    // Process method body
    let hasReturn = false;
    for (const stmt of node.body) {
      this.traverseNode(stmt);
      if (stmt.type === 'ReturnStatement') {
        hasReturn = true;
      }
    }

    // Check if non-void method has return statement
    if (returnType !== 'void' && !hasReturn) {
      this.addWarning(`Method '${methodName}' with return type '${returnType}' may not return a value`, line);
    }

    // Exit method scope
    this.currentScope = this.currentScope.parent;

    return returnType;
  }

  handleVarDecl(node) {
    const name = node.id;
    const declaredType = node.varType;
    const line = node.line || null;

    // Check if variable already declared in current scope
    if (this.currentScope.symbols.has(name)) {
      this.addError(`Duplicate variable declaration '${name}'`, line);
      return null;
    }

    // Validate type
    if (!this.isValidType(declaredType)) {
      this.addError(`Invalid type '${declaredType}'`, line);
      return null;
    }

    // Add to symbol table
    this.currentScope.define(name, declaredType, line, 'variable');

    // Check initialization
    if (node.init) {
      const initType = this.evaluateExpression(node.init);
      if (initType) {
        if (!this.isAssignable(declaredType, initType)) {
          this.addError(`Type mismatch: cannot assign '${initType}' to variable '${name}' of type '${declaredType}'`, line);
        } else {
          this.addInfo(`Variable '${name}' of type '${declaredType}' initialized with '${initType}'`, line);
        }
      }
    } else {
      this.addInfo(`Variable '${name}' of type '${declaredType}' declared`, line);
    }

    return declaredType;
  }

  handleAssignment(node) {
    const name = node.id;
    const line = node.line || null;

    // Check if variable is declared
    const symbol = this.currentScope.lookup(name);
    if (!symbol) {
      this.addError(`Assignment to undeclared variable '${name}'`, line);
      return null;
    }

    const varType = symbol.type;
    const exprType = this.evaluateExpression(node.expr);

    if (!exprType) return null;

    if (!this.isAssignable(varType, exprType)) {
      this.addError(`Type mismatch: cannot assign '${exprType}' to '${varType}' for variable '${name}'`, line);
    } else {
      this.addInfo(`Variable '${name}' assigned value of type '${exprType}'`, line);
    }

    return varType;
  }

  handleIfStatement(node) {
    const condType = this.evaluateExpression(node.condition);
    
    if (condType && condType !== 'boolean') {
      this.addError(`If condition must be boolean, got '${condType}'`, node.line);
    }

    // Traverse consequent
    this.traverseNode(node.consequent);

    // Traverse alternate if exists
    if (node.alternate) {
      this.traverseNode(node.alternate);
    }

    return null;
  }

  handleWhileStatement(node) {
    const condType = this.evaluateExpression(node.condition);
    
    if (condType && condType !== 'boolean') {
      this.addError(`While condition must be boolean, got '${condType}'`, node.line);
    }

    // Traverse body
    this.traverseNode(node.body);

    return null;
  }

  handleForStatement(node) {
    // Create new scope for for loop
    const forScope = new Scope(this.currentScope, 'for-loop');
    this.currentScope = forScope;

    // Process init
    if (node.init) {
      this.traverseNode(node.init);
    }

    // Check condition
    const condType = this.evaluateExpression(node.condition);
    if (condType && condType !== 'boolean') {
      this.addError(`For condition must be boolean, got '${condType}'`, node.line);
    }

    // Process update
    if (node.update) {
      this.evaluateExpression(node.update);
    }

    // Process body
    this.traverseNode(node.body);

    // Exit for scope
    this.currentScope = this.currentScope.parent;

    return null;
  }

  handleReturnStatement(node) {
    if (node.value) {
      return this.evaluateExpression(node.value);
    }
    return 'void';
  }

  handleBlock(node) {
    // Create new scope for block
    const blockScope = new Scope(this.currentScope, 'block');
    this.currentScope = blockScope;

    for (const stmt of node.statements) {
      this.traverseNode(stmt);
    }

    // Exit block scope
    this.currentScope = this.currentScope.parent;

    return null;
  }

  evaluateExpression(node) {
    if (!node) return null;

    switch (node.type) {
      case 'Literal':
        return node.valueType || this.inferLiteralType(node.value);

      case 'Identifier': {
        const name = node.name;
        const symbol = this.currentScope.lookup(name);
        if (!symbol) {
          this.addError(`Undeclared identifier '${name}'`, node.line);
          return null;
        }
        return symbol.type;
      }

      case 'MemberAccess': {
        // For now, allow member access without strict checking
        // In real Java compiler, we'd check if the member exists
        return 'unknown';
      }

      case 'CallExpr': {
        // For System.out.println and other built-in methods, skip checking
        // In real compiler, we'd validate method signatures
        if (node.callee.type === 'MemberAccess') {
          // Built-in method call (like System.out.println)
          return 'void';
        }
        
        // User-defined method call
        const methodName = node.callee.name || 'unknown';
        const symbol = this.currentScope.lookup(methodName);
        
        if (!symbol) {
          // Don't error on built-in methods
          if (['println', 'print', 'printf'].includes(methodName)) {
            return 'void';
          }
          this.addWarning(`Method '${methodName}' not found in scope`, node.line);
          return 'unknown';
        }
        
        return symbol.type;
      }

      case 'BinaryExpr': {
        const leftType = this.evaluateExpression(node.left);
        const rightType = this.evaluateExpression(node.right);
        const op = node.op;

        if (!leftType || !rightType) return null;

        return this.checkBinaryOperation(op, leftType, rightType, node.line);
      }

      case 'UnaryExpr': {
        const exprType = this.evaluateExpression(node.expr);
        const op = node.op;

        if (!exprType) return null;

        if (op === '!') {
          if (exprType !== 'boolean') {
            this.addError(`Unary '!' requires boolean operand, got '${exprType}'`, node.line);
            return null;
          }
          return 'boolean';
        } else if (op === '-' || op === '++' || op === '--') {
          if (!this.isNumericType(exprType)) {
            this.addError(`Unary '${op}' requires numeric operand, got '${exprType}'`, node.line);
            return null;
          }
          return exprType;
        }

        return exprType;
      }

      default:
        return null;
    }
  }

  checkBinaryOperation(op, leftType, rightType, line) {
    const arithOps = ['+', '-', '*', '/', '%'];
    const relOps = ['<', '>', '<=', '>='];
    const eqOps = ['==', '!='];
    const logicalOps = ['&&', '||'];

    if (arithOps.includes(op)) {
      // String concatenation
      if (op === '+' && (leftType === 'String' || rightType === 'String')) {
        return 'String';
      }

      // Numeric operations
      if (!this.isNumericType(leftType) || !this.isNumericType(rightType)) {
        this.addError(`Operator '${op}' requires numeric operands, got '${leftType}' and '${rightType}'`, line);
        return null;
      }

      return this.promoteNumericType(leftType, rightType);
    }

    if (relOps.includes(op)) {
      if (!this.isNumericType(leftType) || !this.isNumericType(rightType)) {
        this.addError(`Operator '${op}' requires numeric operands, got '${leftType}' and '${rightType}'`, line);
        return null;
      }
      return 'boolean';
    }

    if (eqOps.includes(op)) {
      if (!this.isCompatibleForEquality(leftType, rightType)) {
        this.addError(`Operator '${op}' cannot compare '${leftType}' and '${rightType}'`, line);
        return null;
      }
      return 'boolean';
    }

    if (logicalOps.includes(op)) {
      if (leftType !== 'boolean' || rightType !== 'boolean') {
        this.addError(`Logical operator '${op}' requires boolean operands, got '${leftType}' and '${rightType}'`, line);
        return null;
      }
      return 'boolean';
    }

    return null;
  }

  isValidType(type) {
    const validTypes = ['int', 'double', 'float', 'boolean', 'char', 'String', 'void', 'byte', 'short', 'long'];
    
    // Check if it's an array type (e.g., int[], String[])
    if (type && type.endsWith('[]')) {
      const baseType = type.slice(0, -2);
      return validTypes.includes(baseType);
    }
    
    return validTypes.includes(type);
  }

  isNumericType(type) {
    // Remove array brackets if present
    const baseType = type && type.endsWith('[]') ? type.slice(0, -2) : type;
    return ['int', 'double', 'float', 'long', 'byte', 'short'].includes(baseType);
  }

  isCompatibleForEquality(type1, type2) {
    if (type1 === type2) return true;
    if (this.isNumericType(type1) && this.isNumericType(type2)) return true;
    return false;
  }

  isAssignable(targetType, sourceType) {
    if (targetType === sourceType) return true;

    // Handle array types
    if (targetType && targetType.endsWith('[]') && sourceType && sourceType.endsWith('[]')) {
      return targetType === sourceType;
    }

    // Don't allow assigning arrays to non-arrays or vice versa
    if ((targetType && targetType.endsWith('[]')) !== (sourceType && sourceType.endsWith('[]'))) {
      return false;
    }

    // Numeric promotions (only for non-array types)
    if (!targetType.endsWith('[]') && !sourceType.endsWith('[]')) {
      if (targetType === 'double' && this.isNumericType(sourceType)) return true;
      if (targetType === 'float' && ['int', 'byte', 'short'].includes(sourceType)) return true;
      if (targetType === 'long' && ['int', 'byte', 'short'].includes(sourceType)) return true;
      if (targetType === 'int' && ['byte', 'short'].includes(sourceType)) return true;
    }

    return false;
  }

  promoteNumericType(type1, type2) {
    if (type1 === 'double' || type2 === 'double') return 'double';
    if (type1 === 'float' || type2 === 'float') return 'float';
    if (type1 === 'long' || type2 === 'long') return 'long';
    return 'int';
  }

  inferLiteralType(value) {
    if (typeof value === 'number') {
      return Number.isInteger(value) ? 'int' : 'double';
    }
    if (typeof value === 'boolean') return 'boolean';
    if (typeof value === 'string') {
      if (value.startsWith('"')) return 'String';
      if (value.startsWith("'")) return 'char';
    }
    return 'unknown';
  }
}

class Scope {
  constructor(parent, name) {
    this.parent = parent;
    this.name = name;
    this.symbols = new Map(); // name -> { type, line, kind }
    this.children = new Map(); // name -> Scope
  }

  define(name, type, line, kind = 'variable') {
    this.symbols.set(name, { type, line, kind });
  }

  lookup(name) {
    if (this.symbols.has(name)) {
      return this.symbols.get(name);
    }
    if (this.parent) {
      return this.parent.lookup(name);
    }
    return null;
  }
}