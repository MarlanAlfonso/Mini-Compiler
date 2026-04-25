// src/model/lexical.js

export class LexicalAnalyzer {
  constructor() {
    // Java keywords (reserved words)
    this.keywords = new Set([
      'abstract', 'assert', 'boolean', 'break', 'byte', 'case', 'catch',
      'char', 'class', 'const', 'continue', 'default', 'do', 'double',
      'else', 'enum', 'extends', 'final', 'finally', 'float', 'for',
      'if', 'implements', 'import', 'instanceof', 'int', 'interface',
      'long', 'native', 'new', 'package', 'private', 'protected', 'public',
      'return', 'short', 'static', 'strictfp', 'super', 'switch',
      'synchronized', 'this', 'throw', 'throws', 'transient', 'try',
      'void', 'volatile', 'while', 'true', 'false', 'null'
    ]);

    // Operators 
    this.operators = [
      '==', '!=', '<=', '>=', '&&', '||', '++', '--',
      '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=',
      '<<', '>>', '>>>', 
      '+', '-', '*', '/', '%', '=', '<', '>', '!', '&', '|', '^', '~', '?', ':'
    ];

    // Separators
    this.separators = [';', ',', '.', '(', ')', '{', '}', '[', ']'];
  }

  //Main method: analyzes source code and returns tokens + errors
  analyze(input) {
    try {
      const tokens = [];
      const errors = [];
      let line = 1;
      let column = 1;
      let i = 0; // current position in input

      // Main lexer loop: process character by character
      while (i < input.length) {
        const char = input[i];

        // Skip whitespace
        if (/\s/.test(char)) {
          if (char === '\n') {
            line++;
            column = 1;
          } else {
            column++;
          }
          i++;
          continue;
        }

        // Single-line comment: //
        if (char === '/' && input[i + 1] === '/') {
          let comment = '';
          i += 2;
          column += 2;
          while (i < input.length && input[i] !== '\n') {
            comment += input[i];
            i++;
            column++;
          }
          tokens.push({
            type: 'COMMENT',
            value: '//' + comment,
            line,
            column: column - comment.length - 2
          });
          continue;
        }

        // Multi-line comment: /* */
        if (char === '/' && input[i + 1] === '*') {
          let comment = '/*';
          const startLine = line;
          const startColumn = column;
          i += 2;
          column += 2;
          
          while (i < input.length) {
            if (input[i] === '*' && input[i + 1] === '/') {
              comment += '*/';
              i += 2;
              column += 2;
              break;
            }
            if (input[i] === '\n') {
              line++;
              column = 1;
            } else {
              column++;
            }
            comment += input[i];
            i++;
          }
          
          tokens.push({
            type: 'COMMENT',
            value: comment,
            line: startLine,
            column: startColumn
          });
          continue;
        }

        // String literal: "..."
        if (char === '"') {
          let str = '"';
          const startColumn = column;
          i++;
          column++;
          
          while (i < input.length && input[i] !== '"') {
            if (input[i] === '\\' && i + 1 < input.length) {
              str += input[i] + input[i + 1];
              i += 2;
              column += 2;
            } else {
              if (input[i] === '\n') {
                errors.push({
                  line,
                  column: startColumn,
                  message: 'Unterminated string literal'
                });
                break;
              }
              str += input[i];
              i++;
              column++;
            }
          }
          
          if (i < input.length && input[i] === '"') {
            str += '"';
            i++;
            column++;
            tokens.push({
              type: 'STRING_LITERAL',
              value: str,
              line,
              column: startColumn
            });
          } else if (errors.length === 0) {
            errors.push({
              line,
              column: startColumn,
              message: 'Unterminated string literal'
            });
          }
          continue;
        }

        // Character literal: '.'
        if (char === "'") {
          let charLit = "'";
          const startColumn = column;
          i++;
          column++;
          
          if (i < input.length) {
            if (input[i] === '\\' && i + 1 < input.length) {
              charLit += input[i] + input[i + 1];
              i += 2;
              column += 2;
            } else {
              charLit += input[i];
              i++;
              column++;
            }
            
            if (i < input.length && input[i] === "'") {
              charLit += "'";
              i++;
              column++;
              tokens.push({
                type: 'CHAR_LITERAL',
                value: charLit,
                line,
                column: startColumn
              });
            } else {
              errors.push({
                line,
                column: startColumn,
                message: 'Unterminated character literal'
              });
            }
          }
          continue;
        }

        // Numbers: integers and floating-point
        if (/\d/.test(char)) {
          let num = '';
          const startColumn = column;
          let isFloat = false;
          
          while (i < input.length && (/\d/.test(input[i]) || input[i] === '.' || input[i] === 'f' || input[i] === 'F' || input[i] === 'd' || input[i] === 'D' || input[i] === 'L')) {
            if (input[i] === '.') {
              if (isFloat) break; // Second dot
              isFloat = true;
            }
            num += input[i];
            i++;
            column++;
          }
          
          // Check for invalid number format 
          if (i < input.length && /[a-zA-Z_]/.test(input[i]) && !['f', 'F', 'd', 'D', 'L'].includes(input[i - 1])) {
            let invalid = num;
            while (i < input.length && /[a-zA-Z0-9_]/.test(input[i])) {
              invalid += input[i];
              i++;
              column++;
            }
            errors.push({
              line,
              column: startColumn,
              message: `Invalid number format: '${invalid}'`
            });
            continue;
          }
          
          tokens.push({
            type: isFloat ? 'FLOAT_LITERAL' : 'INTEGER_LITERAL',
            value: num,
            line,
            column: startColumn
          });
          continue;
        }

        // Identifiers and Keywords
        if (/[a-zA-Z_$]/.test(char)) {
          let id = '';
          const startColumn = column;
          
          while (i < input.length && /[a-zA-Z0-9_$]/.test(input[i])) {
            id += input[i];
            i++;
            column++;
          }
          
          const type = this.keywords.has(id) ? 'KEYWORD' : 'IDENTIFIER';
          tokens.push({
            type,
            value: id,
            line,
            column: startColumn
          });
          continue;
        }

        // Operators (check multi-character first)
        let foundOperator = false;
        for (const op of this.operators) {
          if (input.substr(i, op.length) === op) {
            tokens.push({
              type: 'OPERATOR',
              value: op,
              line,
              column
            });
            i += op.length;
            column += op.length;
            foundOperator = true;
            break;
          }
        }
        if (foundOperator) continue;

        // Separators
        if (this.separators.includes(char)) {
          tokens.push({
            type: 'SEPARATOR',
            value: char,
            line,
            column
          });
          i++;
          column++;
          continue;
        }

        // Unknown character - Lexical Error
        errors.push({
          line,
          column,
          message: `Unknown character: '${char}' (ASCII: ${char.charCodeAt(0)})`
        });
        i++;
        column++;
      }

      // Generate output
      let output = '';
      const tokensByLine = {};
      
      tokens.forEach(token => {
        if (!tokensByLine[token.line]) {
          tokensByLine[token.line] = [];
        }
        tokensByLine[token.line].push(token);
        output += `<${token.type}, "${token.value}", Line:${token.line}, Col:${token.column}>\n`;
      });

      if (errors.length > 0) {
        return {
          success: false,
          message: 'Lexical analysis failed',
          errors: errors.map(e => `Line ${e.line}, Column ${e.column}: ${e.message}`),
          tokens,
          output
        };
      }

      return {
        success: true,
        message: 'Lexical analysis passed',
        tokens,
        output,
        summary: {
          totalTokens: tokens.length,
          keywords: tokens.filter(t => t.type === 'KEYWORD').length,
          identifiers: tokens.filter(t => t.type === 'IDENTIFIER').length,
          literals: tokens.filter(t => t.type.includes('LITERAL')).length,
          operators: tokens.filter(t => t.type === 'OPERATOR').length,
          separators: tokens.filter(t => t.type === 'SEPARATOR').length
        }
      };

    } catch (error) {
      return {
        success: false,
        message: 'Lexical analysis error',
        errors: [error.message]
      };
    }
  }
}

export function lexicalAnalyze(code) {
  const analyzer = new LexicalAnalyzer();
  return analyzer.analyze(code);
}