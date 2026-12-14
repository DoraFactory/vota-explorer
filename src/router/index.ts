import { isDoraValidatorAddress } from "@/libs/address";
import { useBlockchain } from "@/stores";
import { shallowRef } from "vue";
import { createRouter, createWebHistory, isNavigationFailure, NavigationFailureType, type RouteLocationNormalized } from "vue-router";
// @ts-ignore
import { setupLayouts } from "virtual:generated-layouts";
// @ts-ignore
import routes from "~pages";

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  scrollBehavior(to, from, savedPosition) {
    if (savedPosition) return savedPosition;
    if (to.path !== from.path) return { top: 0 };
  },
  routes: [
    ...setupLayouts(routes),
    { path: '/:chain/uptime/customize', redirect: to => '/' + encodeURIComponent(String(to.params.chain)) + '/uptime' },
    { path: '/:chain/statesync', redirect: to => '/' + encodeURIComponent(String(to.params.chain)) },
    { path: '/wallet/portfolio', redirect: '/wallet/accounts' },
    {
      path: '',
      redirect: import.meta.env.MODE == 'dev' ? '/doravotatestnet':'/doravota'
    }
  ],
});

// Do not let a cancelled route clear feedback for a newer click.
export const pendingRoute = shallowRef<RouteLocationNormalized>();
export const routeLoadFailed = shallowRef(false);
router.afterEach((to, _from, failure) => {
  if (pendingRoute.value === to || isNavigationFailure(failure, NavigationFailureType.duplicated)) {
    pendingRoute.value = undefined;
  }
});
router.onError((_error, to) => {
  if (pendingRoute.value === to) {
    pendingRoute.value = undefined;
    routeLoadFailed.value = true;
  }
});

//update current blockchain
router.beforeEach((to) => {
    pendingRoute.value = to;
    routeLoadFailed.value = false;
    const { chain, address } = to.params
    if(chain){
      const blockchain = useBlockchain()
      if(chain !== blockchain.chainName) {
        blockchain.setCurrent(chain.toString())
      }
      // Correct bookmarked account URLs before the wallet page loads.
      if (typeof address === 'string' && isDoraValidatorAddress(address)) {
        return { path: `/${chain}/staking/${address.toLowerCase()}`, query: to.query, hash: to.hash };
      }
    }
})

// Docs: https://router.vuejs.org/guide/advanced/navigation-guards.html#global-before-guards

export default router;