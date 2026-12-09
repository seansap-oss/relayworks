import './style.css';

export const metadata={title:'RelayWorks | IT consulting, setup and support',description:'We source, configure and launch hosting, domains, websites, software and AV systems for your business.'};

export default function Layout({children}){
  return <html lang="en"><body>{children}</body></html>;
}
