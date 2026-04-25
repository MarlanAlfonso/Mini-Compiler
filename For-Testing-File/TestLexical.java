// Test 1: Lexical Errors
public class TestLexical {
    public static void main(String[] args) {
        int x@ = 10;        // Error: Invalid character '@'
        double y# = 5.5;    // Error: Invalid character '#'
        String name = "Hello;  // Error: Unterminated string
        int 123abc = 5;     // Error: Invalid identifier (starts with digit)
    }
}