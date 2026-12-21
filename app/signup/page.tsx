import AuthForm from '@/components/AuthForm';
import {listingReturnPath} from '@/lib/votes';
export default async function SignUpPage({searchParams}:{searchParams:Promise<{next?:string}>}) {
  const {next}=await searchParams;
  return <AuthForm mode="signup" returnTo={listingReturnPath(next)}/>;
}
