import { integrationValue } from '../lib/integrations.mjs';
import Store from './store';
import { publishedGuides } from '../lib/guides.mjs';
import { packages, setting, storageAvailable } from '../lib/db.mjs';
import { starter } from '../lib/catalog.mjs';
import { origin } from '../lib/security.mjs';

export const dynamic='force-dynamic';

export async function generateMetadata({searchParams}){
  const params=await searchParams;
  return {
    alternates:{canonical:origin()+'/'},
    robots:params.order || !storageAvailable()?{index:false,follow:false}:undefined
  };
}

export default async function Home(){
  const [catalog,settings]=storageAvailable()?await Promise.all([packages(),setting('storefront')]):[starter,{}];
  const active=catalog.filter(item=>item.active);
  const business={
    '@context':'https://schema.org','@type':'Organization',name:'RelayWorks',url:origin()+'/',
    hasOfferCatalog:{
      '@type':'OfferCatalog',name:'IT services',
      itemListElement:active.map(item=>({
        '@type':'Service',name:item.name,description:item.description,serviceType:item.category
      }))
    }
  };
  const initial={checkoutNotice:settings.checkoutNotice,packages:active.map(({adBudget,...item})=>item),methods:{},defaultCurrency:settings.currency||'INR',preview:true};
  return <>
    <script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(business).replaceAll('<','\\u003c')}}/>
    <Store initial={initial} blogEnabled={Boolean((await publishedGuides()).length||(await integrationValue('POLARRANK_READ_TOKEN')))}/>
  </>;
}
