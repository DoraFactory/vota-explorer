import { isDoraValidatorAddress } from "@/libs/address";
import { useBlockchain } from "@/stores";
import { createRouter, createWebHistory } from "vue-router";
// @ts-ignore
import { setupLayouts } from "virtual:generated-layouts";
// @ts-ignore
import routes from "~pages";

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    ...setupLayouts(routes),
    {
      path: '',
      redirect: import.meta.env.MODE == 'dev' ? '/doravotatestnet':'/doravota'
    }
  ],
});

//update current blockchain
router.beforeEach((to) => {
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