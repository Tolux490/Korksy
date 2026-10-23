import { StudentHome } from '@/components/student-home';
import { TutorToday } from '@/components/tutor-today';
import { useSession } from '@/lib/session';

export default function HomeScreen() {
  const { user } = useSession();
  return user?.role === 'tutor' ? <TutorToday /> : <StudentHome />;
}
