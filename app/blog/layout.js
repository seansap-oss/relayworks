import './blog.css';

export const dynamic='force-dynamic';
export default function BlogLayout({children}){
  return <>
    <header><div className="wrap nav">
      <a className="brand" href="/"><span className="mark" aria-hidden="true"/>RelayWorks</a>
      <a className="btn outline" href="/#services">Services</a>
    </div></header>
    <main className="guides">{children}</main>
  </>;
}
