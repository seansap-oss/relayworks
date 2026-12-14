export const defaultCheckoutNotice='Please review your service details and pricing before proceeding with payment.';
export const currencies = ['AUD','USD','INR','EUR'];
export const packageLink = (id, currency) => '/?package='+encodeURIComponent(id)+(currency?'&currency='+encodeURIComponent(currency):'');
export const money = (amount, currency) => new Intl.NumberFormat('en', {
  style:'currency',currency,currencyDisplay:'code',minimumFractionDigits:0
}).format(amount/100);

const service = (id, category, subcategory, name, description, tier, amounts, term='one-time') => ({
  id, category, subcategory, name, description, tier, term:amounts?term:'quote', active:true,
  prices:Object.fromEntries(currencies.map((currency,index)=>[currency,amounts?.[index] ? amounts[index]*100 : null])),
  gstAU:false, gstIN:0, sac:''
});
const hosting='Hosting & backend', domains='Domains & DNS', maintenance='Maintenance & SEO', dev='Development', it='IT & AV';
export const starter = [
  service('hosting',hosting,'Cloud hosting','Cloud Hosting Setup','We recommend a provider and configure a starter cloud instance, HTTPS, and a standard website deployment.','Basic',[89,59,4900,55]),
  service('cloud-medium',hosting,'Cloud hosting','Managed Cloud Launch','We configure staging and production, connect backups, and set up basic uptime monitoring.','Medium',[229,149,12900,139]),
  service('domain',domains,'Domains','Domain Finding & Setup','We shortlist names and registrars, help you register in your name, and connect one domain to your site.','Basic',[49,33,2700,30]),
  service('web-starter',dev,'Websites','Starter Website Development','A responsive site of up to three pages with a contact form, basic SEO setup, and launch support.','Basic',[689,459,38900,429]),
  service('cloud-custom',hosting,'Cloud hosting','Custom Cloud Architecture','We scope migrations, high-traffic environments, and specialised infrastructure around your requirements.','Custom'),
  service('backend',hosting,'Backend','Managed Backend Setup','We set up a database, sign-in, storage, and API connectivity for your app.','Medium',[329,219,16900,199]),
  service('domain-medium',domains,'Domains','Domain Transfer & DNS Setup','We plan a transfer, set up DNS and redirects, and check website and email records after the change.','Medium',[119,79,6900,74]),
  service('domain-custom',domains,'Domains','Custom Domain Management','We plan a domain portfolio, complex transfers, or DNS changes across multiple sites and providers.','Custom'),
  service('dns',domains,'Configuration','IT Configuration','We configure one service, such as DNS, business email, SSL, or a software integration.','Basic',[59,39,3300,36]),
  service('configuration-medium',domains,'Configuration','Connected IT Setup','We connect up to three services, test them together, and document the setup for your team.','Medium',[169,109,9500,99]),
  service('configuration-custom',domains,'Configuration','Custom IT Configuration','We scope a multi-system rollout, migration, or troubleshooting project.','Custom'),
  service('domain-care',domains,'Domains','Domain Maintenance','We check renewals and handle agreed routine DNS changes for one domain.','Basic',[69,45,3900,42],'year'),
  service('seo',maintenance,'SEO','SEO Setup','We review one site and configure metadata, sitemap, and search console basics.','Basic',[149,99,8500,89]),
  service('seo-medium',maintenance,'SEO','Technical SEO & Fixes','We audit indexing and performance, implement agreed fixes, and provide a prioritised action list.','Medium',[329,219,18900,199]),
  service('seo-custom',maintenance,'SEO','Custom SEO Project','We scope SEO work for a redesign, migration, multi-location business, or larger site.','Custom'),
  service('care',maintenance,'Website care','Website Care','We handle agreed software updates, backup checks, and routine fixes for one site.','Basic',[119,79,6900,74],'month'),
  service('web-medium',dev,'Websites','Business Website Development','A tailored business site of up to six pages with a CMS, launch support, and a handover session.','Medium',[1590,1050,89000,990]),
  service('frontend',dev,'Websites','Custom Website Development','We design and build a custom website, portal, storefront, or frontend for an existing system.','Custom'),
  service('saas',dev,'Apps and SaaS','SaaS & App Development','We scope and develop SaaS products, internal tools, and iOS or Android apps.','Custom'),
  service('av-consult',it,'AV and workplace IT','IT & AV Consultation','We help source and configure workplace technology, presentation systems, meeting rooms, and audio-visual equipment.','Custom'),
  service('custom-it',it,'Custom IT','Custom IT Services','Tell us what you need fixed, installed, integrated, or configured. We’ll scope the work and quote a service fee.','Custom')
];
