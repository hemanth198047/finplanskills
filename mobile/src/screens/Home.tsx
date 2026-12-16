import React from "react";
import { RefreshControl, ScrollView, Text, View } from "react-native";
import { Banner, Card, H1, H2, Muted, Row } from "../ui/bits";
import { c } from "../ui/theme";
import { useApp } from "../ui/context";
import { useLoad } from "../ui/useLoad";
import { formatMoney } from "../lib/money";

export default function Home() {
  const { api, locale, currency } = useApp(), { data, error, offline, at, loading, reload } = useLoad("summary", () => api.summary());
  const m = (n: number) => formatMoney(n, currency, locale);
  return (
    <ScrollView contentContainerStyle={{ padding: 16 }} refreshControl={<RefreshControl refreshing={loading} onRefresh={reload} tintColor={c.violet} />}>
      <H1>{data?.household.name ?? "Home"}</H1><Muted>{data ? data.period.label : "Loading…"}</Muted><View style={{ height: 12 }} />
      {offline && at ? <Banner tone="warn">No connection. Showing what was saved on {new Date(at).toLocaleString("en-IN")}.</Banner> : error ? <Banner tone="error">{error}</Banner> : null}
      {data && !data.hasAccounts ? <Banner tone="info">Add an account on the website and it will show up here.</Banner> : null}
      {data ? <>
        <Card><Muted>Money in your accounts</Muted><Text style={{ fontSize: 34, fontWeight: "800", color: c.ink }}>{m(data.liquidMinor)}</Text>
          {data.mixedCurrency ? <Muted>Some accounts use other currencies and are not added in.</Muted> : null}</Card>
        <View style={{ flexDirection: "row", gap: 12 }}>
          <Card style={{ flex: 1, backgroundColor: c.lagoonWash, borderColor: c.lagoon }}><Muted>In this month</Muted><Text style={{ fontSize: 20, fontWeight: "800", color: c.lagoonDeep }}>{m(data.flow.in_minor)}</Text></Card>
          <Card style={{ flex: 1, backgroundColor: c.coralWash, borderColor: c.coral }}><Muted>Out this month</Muted><Text style={{ fontSize: 20, fontWeight: "800", color: c.coralDeep }}>{m(data.flow.out_minor)}</Text></Card>
        </View>
        {data.topCategories.length > 0 ? <Card><H2>Where it went</H2>{data.topCategories.map((x) => <Row key={x.id} left={`${x.emoji} ${x.name}`} right={m(x.minor)} />)}</Card> : null}
        {data.accounts.length > 0 ? <Card><H2>Accounts</H2>{data.accounts.map((a) => <Row key={a.id} left={a.name} sub={a.stale ? "Balance not checked for a while" : undefined} right={formatMoney(a.balanceMinor, a.currency, locale)} />)}</Card> : null}
        {data.owedOnCardsMinor > 0 || data.debtsMinor > 0 ? <Card><H2>What you owe</H2>{data.owedOnCardsMinor > 0 ? <Row left="On cards" right={m(data.owedOnCardsMinor)} /> : null}{data.debtsMinor > 0 ? <Row left="Loans" right={m(data.debtsMinor)} /> : null}</Card> : null}
        {data.review.uncategorised + data.review.possible_duplicates + data.review.possible_transfers > 0 ? <Card><H2>Worth a look on the website</H2><Muted>{data.review.uncategorised} without a category · {data.review.possible_duplicates} possible duplicates · {data.review.possible_transfers} possible transfers</Muted></Card> : null}
        <Muted>Figures are worked out by your Hearth server from the records it has. Imported and typed entries are only as complete as what was added.</Muted>
      </> : null}
    </ScrollView>
  );
}
