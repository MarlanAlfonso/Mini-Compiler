// Test 3: Semantic Errors
public class TestSemantic {
    public static void main(String[] args) {
        int a = 10;
        double b = 5.5;
        boolean flag = true;
        
        a = b;              // Error: Type mismatch (cannot assign double to int)
        
        int c = x + 5;      // Error: Variable 'x' not declared
        
        if (a + b) {        // Error: Condition must be boolean, not numeric
            c = 10;
        }
        
        int d = 5;
        int d = 10;         // Error: Duplicate variable declaration
        
        flag = a > b + "text";  // Error: Invalid operation (can't add String to double)
    }
}