import Link from "next/link";
import type { ClassDetail, ClassSummary } from "./contracts";

export function ClassFacts({ classroom }: { classroom: ClassSummary }) {
  return (
    <dl className="class-facts">
      <div>
        <dt>Pelaksanaan kegiatan</dt>
        <dd>{classroom.runCode}</dd>
      </div>
      <div>
        <dt>Guru penanggung jawab</dt>
        <dd>{classroom.teacher}</dd>
      </div>
      <div className="class-facts-count">
        <dt>Jumlah peserta</dt>
        <dd>
          <strong>{classroom.participants}</strong> <span>siswa terdaftar</span>
        </dd>
      </div>
    </dl>
  );
}

export function ClassTable({ classes, page, base = "/peneliti/kelas" }: {
  classes: ClassSummary[];
  page: number;
  base?: "/peneliti/kelas" | "/guru/kelas";
}) {
  return (
    <>
      <p className="class-table-hint">Geser tabel ke samping untuk melihat semua kolom.</p>
      <div className="class-table-wrap" role="region" aria-label="Tabel daftar kelas" tabIndex={0}>
        <table className="class-table class-list-table">
          <caption className="sr-only">Daftar kelas, guru, jumlah peserta, dan status kelas</caption>
          <thead>
            <tr>
              <th scope="col">No.</th>
              <th scope="col">Nama kelas</th>
              <th scope="col">Guru</th>
              <th scope="col" className="class-list-count">Peserta</th>
              <th scope="col">Status</th>
              <th scope="col">Aksi</th>
            </tr>
          </thead>
          <tbody>
            {classes.map((classroom, index) => (
              <tr key={classroom.id}>
                <td className="class-row-number">{(page - 1) * 20 + index + 1}</td>
                <th scope="row">
                  {classroom.name}
                  <small className="class-list-period">{classroom.runCode}</small>
                </th>
                <td>{classroom.teacher}</td>
                <td className="class-list-count">{classroom.participants}<span className="sr-only"> siswa</span></td>
                <td className="class-list-status">{classroom.readiness}</td>
                <td>
                  <Link className="class-list-detail" href={`${base}/${classroom.id}`}>
                    Lihat detail<span className="sr-only"> {classroom.name}</span><span aria-hidden="true"> →</span>
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

export function ParticipantTable({
  members,
  page,
}: {
  members: ClassDetail["members"];
  page: number;
}) {
  return (
    <>
      <p className="class-table-hint">
        Geser tabel ke samping untuk melihat semua kolom.
      </p>
      <div
        className="class-table-wrap"
        role="region"
        aria-label="Tabel daftar peserta"
        tabIndex={0}
      >
        <table className="class-table">
          <caption className="sr-only">
            Daftar akun siswa dan kelompok peserta kelas
          </caption>
          <thead>
            <tr>
              <th scope="col">No.</th>
              <th scope="col">Username / kode akun</th>
              <th scope="col">Kelompok</th>
            </tr>
          </thead>
          <tbody>
            {members.map((member, index) => (
              <tr key={member.id}>
                <td className="class-row-number">
                  {(page - 1) * 50 + index + 1}
                </td>
                <th scope="row">{member.username}</th>
                <td>
                  <span
                    className={`class-group ${member.group === "EXPERIMENTAL" ? "class-group-experimental" : "class-group-control"}`}
                  >
                    {member.group === "EXPERIMENTAL" ? "Eksperimen" : "Kontrol"}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
