if(new URLSearchParams(location.search).has('market')){
 import('./market.js')
}else{
 import('./app.js')
}
