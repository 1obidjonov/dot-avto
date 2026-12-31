import Link from "next/link";
export default function Nf() {
  return <div className="a-none"><h1 className="display">Такой записи нет</h1><p className="dim">Её удалили, или в адресе ошибка.</p><Link className="btn" href="/">На главную</Link></div>;
}
