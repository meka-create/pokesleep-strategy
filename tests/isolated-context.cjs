'use strict';
const vm=require('node:vm');
// One fresh realm per loader. Keep its own built-ins and module globals.
// On recent Node 22, avoid proxy lookups in the simulation's hot loops.
module.exports=bindings=>Object.assign(vm.createContext(vm.constants?.DONT_CONTEXTIFY ?? {}),bindings);
