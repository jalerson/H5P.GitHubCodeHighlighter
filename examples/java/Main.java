import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

/** Groups and summarizes student grades using records and streams (Java 17+). */
public class Main {

    record Student(String name, String group, double grade) {
        boolean passed() {
            return grade >= 6.0;
        }
    }

    public static void main(String[] args) {
        List<Student> students = List.of(
            new Student("Alice", "CS-1", 8.5),
            new Student("Bruno", "CS-1", 5.0),
            new Student("Carla", "CS-2", 9.2),
            new Student("David", "CS-2", 6.8),
            new Student("Elena", "CS-2", 4.3)
        );

        Map<String, Double> averageByGroup = students.stream()
            .collect(Collectors.groupingBy(Student::group,
                Collectors.averagingDouble(Student::grade)));

        averageByGroup.forEach((group, average) ->
            System.out.printf("Group %s average: %.2f%n", group, average));

        students.stream()
            .filter(Student::passed)
            .sorted(Comparator.comparingDouble(Student::grade).reversed())
            .forEach(s -> System.out.printf("Passed: %s (%.1f)%n", s.name(), s.grade()));
    }
}
