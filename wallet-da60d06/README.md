# Vota Explorer · 钱包菜单与资产验收

[测试网账户](https://vota-testnet-explorer.dorafactory.org/wallet/accounts) · [测试网资产](https://vota-testnet-explorer.dorafactory.org/wallet/portfolio) · [dev 提交](https://github.com/DoraFactory/vota-explorer/commit/da60d06d4f206e6033df5297e4a2331606c054c2) · [构建与部署](https://github.com/DoraFactory/vota-explorer/actions/runs/49087500052)

本组截图取自公开测试网。钱包操作使用隔离浏览器中的临时 Keplr 空账户，大额资产来自另行关注的公开测试网地址。中文关注截图使用预置的关注记录。手机布局通过 Chrome 调整视口检查。未签名或广播交易。

| 检查 | 结果 |
| --- | --- |
| 账户菜单 | 连接地址自动载入，断开后仅保留手动关注地址 |
| 持有总量 | 余额、质押、赎回中按最小单位求和，奖励和其他币种分列 |
| 兼容性 | 旧关注地址保留，重叠地址只计一次，忽略旧记录的查询端点 |
| 异常模拟 | 注入委托接口 503，余额可见，合计暂缺，刷新后恢复 |
| 本地测试 | 50 项通过，类型检查、测试网构建通过 |

默认简化长小数，点击“显示完整精度”可核对各项原值。各类资产由独立接口查询，区块推进时读数可能跨高度。截图中的数字只代表采集时的测试网状态。

## 01 · 连接 Keplr，在右上角钱包菜单选择 Accounts。核对地址，空账户各项应为 0。

![连接 Keplr，在右上角钱包菜单选择 Accounts。核对地址，空账户各项应为 0。](01-keplr-accounts.png)

## 02 · 在钱包菜单选择 Portfolio，确认空账户显示 0 DORA。

![在钱包菜单选择 Portfolio，确认空账户显示 0 DORA。](02-keplr-portfolio.png)

## 03 · 回到账户页选择 Receive。核对二维码下的地址与连接地址是否一致。

![回到账户页选择 Receive。核对二维码下的地址与连接地址是否一致。](03-receive.png)

## 04 · 点击 Watch address，输入公开的测试网地址。两张卡片分别标记已连接和仅关注。

![点击 Watch address，输入公开的测试网地址。两张卡片分别标记已连接和仅关注。](04-accounts-multi.png)

## 05 · 打开 Portfolio，查看两个地址的合计及分布。待领取奖励单列。

![打开 Portfolio，查看两个地址的合计及分布。待领取奖励单列。](05-portfolio-multi.png)

## 06 · 在窄屏上核对两个账户、关注状态和分类余额。

![在窄屏上核对两个账户、关注状态和分类余额。](06-accounts-mobile.png)

## 07 · 在手机布局查看汇总、质押和其他代币。

![在手机布局查看汇总、质押和其他代币。](07-portfolio-mobile.png)

## 08 · 切换中文，在只有关注地址时查看资产。

![切换中文，在只有关注地址时查看资产。](08-watch-zh-mobile.png)

## 09 · 切换浅色模式，在账户页点击地址可进入链上详情。

![切换浅色模式，在账户页点击地址可进入链上详情。](09-watch-accounts-light.png)

## 10 · 从账户页进入添加网络页面，确认网络和节点地址。

![从账户页进入添加网络页面，确认网络和节点地址。](10-wallet-keplr.png)

## 11 · 在验证人监控中选择自定义，打开添加验证人窗口。

![在验证人监控中选择自定义，打开添加验证人窗口。](11-modal.png)

## 12 · 勾选验证人并保存，查看链上签名索引。

![勾选验证人并保存，查看链上签名索引。](12-uptime-customize.png)

## 13 · 直接打开状态同步页面，核对参考高度和区块哈希。

![直接打开状态同步页面，核对参考高度和区块哈希。](13-statesync.png)

## 14 · 查看代币单位与 DORA 发行量。

![查看代币单位与 DORA 发行量。](14-supply.png)

## 15 · 打开共识页面，检查节点地址栏和说明。

![打开共识页面，检查节点地址栏和说明。](15-consensus.png)
