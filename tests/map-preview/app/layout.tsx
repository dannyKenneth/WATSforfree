import '../../../app/globals.css';
export default function Layout({children}:{children:React.ReactNode}){
  return <html lang="en"><body><p className="bg-amber-300 p-3 text-center text-slate-950">LOCAL FIXTURES ONLY — not real offers</p>{children}</body></html>;
}
