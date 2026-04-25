// Test 4: All analysis passed
public class TestCorrect {
    public static void main(String[] args) {
        int m = 5;
        double n = 2.5;
        double result = m + n;  // Type promotion is okay here
        boolean flag = true;
        flag = !flag;
        System.out.println("Result: " + result + ", Flag: " + flag);
    }
}