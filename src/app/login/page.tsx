import { redirect } from 'next/navigation';

export default function GenericLoginPage() {
  redirect('/user/login');
}
