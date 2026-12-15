const search=new URLSearchParams(location.search)
if(search.has('run')){
 import('./dispatch.js')
}else if(search.has('market')){
 import('./market.js')
}else{
 import('./app.js')
}
