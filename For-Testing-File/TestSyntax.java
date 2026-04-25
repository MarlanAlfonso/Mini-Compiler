// Test 2: Syntax Errors
public class TestSyntax {
    public static void main(String[] args) {
        int a = 10          // Error: Missing semicolon
        double b = 5.5;
        
        if (a > 5 {         // Error: Missing closing parenthesis
            b = b + 1.0;
        }
        
        int c = (a + b;     // Error: Mismatched parentheses
        
        return a            // Error: Missing semicolon
    }
}