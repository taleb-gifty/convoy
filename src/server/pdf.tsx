import "server-only";
import { Document, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import type { MonthlyReport } from "@/lib/report";
import { prettyDate } from "@/lib/format";

const s = StyleSheet.create({
  page: { padding: 36, fontSize: 9, fontFamily: "Helvetica", color: "#1b1f24" },
  title: { fontSize: 16, fontFamily: "Helvetica-Bold", marginBottom: 2 },
  sub: { fontSize: 9, color: "#555", marginBottom: 14 },
  kpis: { flexDirection: "row", marginBottom: 16 },
  kpi: { flex: 1, borderWidth: 1, borderColor: "#dde1e6", borderRadius: 4, padding: 8, marginRight: 6 },
  kpiN: { fontSize: 16, fontFamily: "Helvetica-Bold" },
  kpiL: { fontSize: 8, color: "#555", marginTop: 2 },
  h2: { fontSize: 11, fontFamily: "Helvetica-Bold", marginTop: 8, marginBottom: 6 },
  tr: { flexDirection: "row", borderBottomWidth: 0.5, borderBottomColor: "#e5e7eb", paddingVertical: 3 },
  th: { fontFamily: "Helvetica-Bold", color: "#555", fontSize: 8 },
  total: { fontFamily: "Helvetica-Bold" },
  note: { fontSize: 8, color: "#555", marginTop: 3 },
  vehicle: { marginBottom: 14, borderWidth: 1, borderColor: "#dde1e6", borderRadius: 4, padding: 10 },
  vHead: { fontSize: 12, fontFamily: "Helvetica-Bold" },
  footer: { position: "absolute", bottom: 20, left: 36, right: 36, fontSize: 7, color: "#888", flexDirection: "row", justifyContent: "space-between" },
});

function Cell({ w, children, right }: { w: number | string; children: React.ReactNode; right?: boolean }) {
  return <Text style={{ width: w, textAlign: right ? "right" : "left", paddingRight: 4 }}>{children}</Text>;
}

function Footer({ label }: { label: string }) {
  return (
    <View style={s.footer} fixed>
      <Text>{label}</Text>
      <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
    </View>
  );
}

export async function monthlyPdf(r: MonthlyReport, opts: { title: string; subtitle: string; generated: string }) {
  const cols = [
    { k: "date", l: "Date", w: "16%" },
    { k: "time", l: "Time", w: "7%" },
    { k: "route", l: "Route", w: "15%" },
    { k: "planned", l: "Planned", w: "8%", n: true },
    { k: "boarded", l: "Boarded", w: "8%", n: true },
    { k: "passengers", l: "Passengers", w: "10%", n: true },
    { k: "absent", l: "Absent", w: "7%", n: true },
    { k: "notCheckedIn", l: "Not checked in", w: "11%", n: true },
    { k: "vehiclesMoved", l: "Vehicles moved", w: "11%", n: true },
    { k: "parked", l: "Parked", w: "7%", n: true },
  ] as const;

  const doc = (
    <Document title={opts.title}>
      <Page size="A4" style={s.page}>
        <Text style={s.title}>{opts.title}</Text>
        <Text style={s.sub}>{opts.subtitle} Generated {opts.generated}.</Text>
        <View style={s.kpis}>
          {[
            [r.movements, "Movements"],
            [r.totals.vehiclesMoved, "Vehicle trips"],
            [r.totals.passengers, "Passengers carried"],
            [r.totals.absent, "Absences"],
            [r.attendancePct === null ? "—" : `${r.attendancePct}%`, "Attendance"],
          ].map(([n, l]) => (
            <View key={String(l)} style={s.kpi}>
              <Text style={s.kpiN}>{String(n)}</Text>
              <Text style={s.kpiL}>{String(l)}</Text>
            </View>
          ))}
        </View>

        <Text style={s.h2}>Movement by movement</Text>
        <View style={[s.tr, s.th]} fixed>
          {cols.map((c) => <Cell key={c.k} w={c.w} right={"n" in c}>{c.l}</Cell>)}
        </View>
        {r.rows.length === 0 && <Text style={{ paddingVertical: 6, color: "#555" }}>No completed movements in this period.</Text>}
        {r.rows.map((row) => (
          <View key={row.id} style={s.tr} wrap={false}>
            {cols.map((c) => (
              <Cell key={c.k} w={c.w} right={"n" in c}>
                {c.k === "date" ? prettyDate(row.date) : c.k === "route" ? row.route.replace(" → ", " to ") : String(row[c.k])}
              </Cell>
            ))}
          </View>
        ))}
        <View style={[s.tr, s.total]}>
          <Cell w="38%">Total</Cell>
          <Cell w="8%" right>{r.totals.planned}</Cell>
          <Cell w="8%" right>{r.totals.boarded}</Cell>
          <Cell w="10%" right>{r.totals.passengers}</Cell>
          <Cell w="7%" right>{r.totals.absent}</Cell>
          <Cell w="11%" right>{r.totals.notCheckedIn}</Cell>
          <Cell w="11%" right>{r.totals.vehiclesMoved}</Cell>
          <Cell w="7%" right>{r.totals.parked}</Cell>
        </View>

        <View wrap={false}>
          <Text style={[s.h2, { marginTop: 16 }]}>Most frequent absences (absent or not checked in)</Text>
          <View style={[s.tr, s.th]}>
            <Cell w="50%">Person</Cell>
            <Cell w="25%">ID</Cell>
            <Cell w="25%" right>Times</Cell>
          </View>
          {r.topAbsentees.length === 0 && <Text style={{ paddingVertical: 6, color: "#555" }}>None.</Text>}
          {r.topAbsentees.map((a) => (
            <View key={a.personId} style={s.tr}>
              <Cell w="50%">{a.fullName}</Cell>
              <Cell w="25%">{a.personId}</Cell>
              <Cell w="25%" right>{a.times}</Cell>
            </View>
          ))}
        </View>

        <View wrap={false} style={{ marginTop: 16 }}>
          <Text style={s.h2}>Notes</Text>
          <Text style={s.note}>A movement counts once Finish onboarding was pressed for it. Vehicle trips are vehicles whose assigned driver checked in; parked vehicles did not move.</Text>
          <Text style={s.note}>Passengers carried excludes drivers (a driver whose vehicle was parked and who rode along counts as a passenger). Attendance is boarded people divided by people planned.</Text>
        </View>
        <Footer label={opts.title} />
      </Page>
    </Document>
  );
  return renderToBuffer(doc);
}

export type ManifestVehicle = {
  vehicleId: string;
  make: string;
  plate: string;
  driverName: string | null;
  driverId: string | null;
  state: string;
  passengers: { personId: string; fullName: string; status: string }[];
  seats: number;
};

export async function manifestPdf(info: { title: string; subtitle: string }, vehicles: ManifestVehicle[]) {
  const doc = (
    <Document title={info.title}>
      {vehicles.map((v) => (
        <Page key={v.vehicleId} size="A5" style={s.page}>
          <Text style={s.title}>{info.title}</Text>
          <Text style={s.sub}>{info.subtitle}</Text>
          <Text style={s.vHead}>{v.vehicleId} · {v.make} · {v.plate}</Text>
          <Text style={{ marginTop: 4, marginBottom: 10 }}>
            Driver: {v.driverName ?? "—"} {v.driverId ? `(${v.driverId})` : ""}   ·   {v.state === "PARKED" ? "PARKED" : `${v.passengers.filter((p) => p.status !== "ABSENT").length}/${v.seats} seats`}
          </Text>
          <View style={[s.tr, s.th]}>
            <Cell w="8%">#</Cell>
            <Cell w="52%">Passenger</Cell>
            <Cell w="20%">ID</Cell>
            <Cell w="20%">Check</Cell>
          </View>
          {v.passengers.map((p, i) => (
            <View key={p.personId} style={[s.tr, { paddingVertical: 6 }]}>
              <Cell w="8%">{i + 1}</Cell>
              <Cell w="52%">{p.fullName}</Cell>
              <Cell w="20%">{p.personId}</Cell>
              <Cell w="20%">{p.status === "PLANNED" ? "[   ]" : p.status === "BOARDED" ? "Boarded" : p.status === "ABSENT" ? "Absent" : "Not checked in"}</Cell>
            </View>
          ))}
          {v.passengers.length === 0 && <Text style={{ paddingVertical: 6, color: "#555" }}>No passengers.</Text>}
          <Footer label={`${info.title} · ${v.vehicleId}`} />
        </Page>
      ))}
    </Document>
  );
  return renderToBuffer(doc);
}
