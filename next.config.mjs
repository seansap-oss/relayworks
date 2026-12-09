const config = {
  poweredByHeader:false,
  serverExternalPackages:['pdfkit','pngjs','qrcode','jsqr'],
  outputFileTracingIncludes:{
    '/api/**':[
      './node_modules/@fontsource/noto-sans/files/noto-sans-latin-*-normal.woff',
      './node_modules/@fontsource/noto-sans-devanagari/files/noto-sans-devanagari-devanagari-400-normal.woff'
    ]
  },
  async headers(){
    return [{source:'/:path*',headers:[
      {key:'Referrer-Policy',value:'no-referrer'},
      {key:'X-Content-Type-Options',value:'nosniff'},
      {key:'X-Frame-Options',value:'DENY'}
    ]}];
  }
};
export default config;
