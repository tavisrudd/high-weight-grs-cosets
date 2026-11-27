#!/usr/bin/env python3
"""Exact check of the binary r in {6,7} Lucas-carrier arithmetic on deleted support.

Paper: papers/high_weight_grs_cosets (thm:main, prop:r6-nucleus, prop:r7-central).
Conventions (sec:dictionary): f = (a_0:...:a_{r-1}) in divided-power coordinates,
nu([u:v]) = (u x + v y)^[n] with coordinates u^{n-i} v^i, n = r-1;
H_f = [[a_0..a_{r-2}],[a_1..a_{r-1}]], W_f = ker H_f in Sym^{r-2}; a member
b = (b_0..b_{r-2}) vanishes at [u:v] iff sum_i b_i u^{r-2-i} v^i = 0.
Point labels: affine t in F_q is the integer t (polynomial basis), infinity is label q.

d_S(f) = least |T|, T subset S, with f in span nu(T).

Usage (from supplement/evidence/binary-carrier):
  uv run --no-project --with numpy==2.5.4 python binary_carrier_check.py OUT.json
  ... --check binary-carrier-certificate.json  (regenerate + byte compare)
"""

import hashlib
import itertools
import json
import math
import sys

import numpy as np

SCHEMA = "binary-carrier/1"
MODULI = {3: 0b1011, 4: 0b10011, 5: 0b100101, 6: 0b1000011, 7: 0b10000011}


class GF:
    def __init__(self, m):
        self.m, self.q, mod = m, 1 << m, MODULI[m]
        q = self.q
        exp = [0] * (2 * q)
        x = 1
        for i in range(q - 1):
            exp[i] = x
            x <<= 1
            if x & q:
                x ^= mod
        assert x == 1 and len(set(exp[: q - 1])) == q - 1, "modulus not primitive"
        for i in range(q - 1, 2 * q):
            exp[i] = exp[i - (q - 1)]
        log = [0] * q
        for i in range(q - 1):
            log[exp[i]] = i
        self.exp, self.log = exp, log
        self.MUL = [[0] * q for _ in range(q)]
        for a in range(1, q):
            for b in range(1, q):
                self.MUL[a][b] = exp[log[a] + log[b]]
        self.npMUL = np.array(self.MUL, dtype=np.int64)
        self.gen = exp[1]

    def mul(self, a, b):
        return self.MUL[a][b]

    def inv(self, a):
        assert a
        return self.exp[(self.q - 1 - self.log[a]) % (self.q - 1)]

    def pw(self, a, k):
        if k == 0:
            return 1
        if a == 0:
            return 0
        return self.exp[(self.log[a] * k) % (self.q - 1)]


# ---------------------------------------------------------------- linear algebra
def rref(F, rows):
    M = [list(r) for r in rows]
    piv, rk = [], 0
    ncol = len(M[0]) if M else 0
    for c in range(ncol):
        p = next((i for i in range(rk, len(M)) if M[i][c]), None)
        if p is None:
            continue
        M[rk], M[p] = M[p], M[rk]
        iv = F.inv(M[rk][c])
        M[rk] = [F.mul(iv, x) for x in M[rk]]
        for i in range(len(M)):
            if i != rk and M[i][c]:
                fct = M[i][c]
                M[i] = [x ^ F.mul(fct, y) for x, y in zip(M[i], M[rk])]
        piv.append(c)
        rk += 1
    return M[:rk], piv


def rank(F, rows):
    return len(rref(F, rows)[0])


def kernel(F, rows, ncol):
    R, piv = rref(F, rows)
    free = [c for c in range(ncol) if c not in piv]
    basis = []
    for fc in free:
        v = [0] * ncol
        v[fc] = 1
        for i, pc in enumerate(piv):
            v[pc] = R[i][fc]  # char 2: -x = x
        basis.append(v)
    return basis


def normalize(F, v):
    v = list(v)
    for x in v:
        if x:
            iv = F.inv(x)
            return tuple(F.mul(iv, y) for y in v)
    raise ValueError("zero vector")


# ---------------------------------------------------------------- geometry
def points(F):
    return list(range(F.q + 1))  # label q = infinity


def hom(F, lab):
    return (0, 1) if lab == F.q else (1, lab)


def nu(F, lab, n):
    u, v = hom(F, lab)
    return [F.mul(F.pw(u, n - i), F.pw(v, i)) for i in range(n + 1)]


def lab_of(F, uv):
    u, v = uv
    if u == 0:
        assert v
        return F.q
    return F.mul(v, F.inv(u))


def odd_binom(a, b):
    return 0 <= b <= a and (b & ~a) == 0


def dp_matrix(F, g, n):
    """Action of x->al x+ga y, y->be x+de y on Gamma^n E (char 2); M[j][i] = coeff of e_j in g(e_i)."""
    al, be, ga, de = g
    M = [[0] * (n + 1) for _ in range(n + 1)]
    for i in range(n + 1):
        for j in range(n - i + 1):
            for k in range(i + 1):
                if odd_binom(n - j - k, i - k) and odd_binom(j + k, j):
                    c = F.mul(F.mul(F.pw(al, n - i - j), F.pw(ga, j)), F.mul(F.pw(be, i - k), F.pw(de, k)))
                    M[j + k][i] ^= c
    return M


def apply(F, M, f):
    n1 = len(f)
    out = [0] * n1
    for i in range(n1):
        if f[i]:
            for j in range(n1):
                out[j] ^= F.mul(M[j][i], f[i])
    return out


def mobius(F, g, lab):
    al, be, ga, de = g
    u, v = hom(F, lab)
    return lab_of(F, (F.mul(u, al) ^ F.mul(v, be), F.mul(u, ga) ^ F.mul(v, de)))


def generators(F):
    gens = [(1, 0, 1 << i, 1) for i in range(F.m)]  # t -> t + basis element
    gens.append((1, 0, 0, F.gen))  # t -> gen * t
    gens.append((0, 1, 1, 0))  # t -> 1/t
    return gens


def check_equivariance(F, n, mats, gens):
    for g, M in zip(gens, mats):
        for lab in points(F):
            img = apply(F, M, nu(F, lab, n))
            assert normalize(F, img) == normalize(F, nu(F, mobius(F, g, lab), n)), "dp action mismatch"


def orbit(F, mats, start):
    start = normalize(F, start)
    seen, stack = {start}, [start]
    while stack:
        v = stack.pop()
        for M in mats:
            w = normalize(F, apply(F, M, v))
            if w not in seen:
                seen.add(w)
                stack.append(w)
    return seen


def e(n, j):
    v = [0] * (n + 1)
    v[j] = 1
    return v


def carrier(F, r):
    n = r - 1
    if r == 6:
        pts = {normalize(F, [0, 0, a, b, 0, 0]) for a in range(F.q) for b in range(F.q) if a or b}
    else:
        pts = {normalize(F, e(n, 3))}
    return sorted(pts)


def catalecticant_rank(F, f, rows):
    L = len(f) - rows + 1
    return rank(F, [f[i : i + L] for i in range(rows)])


# ---------------------------------------------------------------- witness families
def witnesses_hankel(F, f):
    """All root sets R (|R| = r-2, subset P^1(F_q)) of split squarefree members of W_f."""
    r = len(f)
    deg_g = r - 2
    H = [f[0 : r - 1], f[1:r]]
    K = kernel(F, H, r - 1)
    k = len(K)
    q = F.q
    ts = np.arange(q)
    # evaluation vectors at affine t: sum_i b_i t^i ; coefficient vectors b
    E = [np.array([0] * q, dtype=np.int64) for _ in range(k)]
    for bi, b in enumerate(K):
        vals = [0] * q
        for t in range(q):
            acc = 0
            for i, c in enumerate(b):
                acc ^= F.mul(c, F.pw(t, i))
            vals[t] = acc
        E[bi] = np.array(vals, dtype=np.int64)
    C = [np.array(b, dtype=np.int64) for b in K]
    MUL = F.npMUL
    out = set()
    nmembers = 0
    for lead in range(k):
        free = list(range(lead + 1, k))
        if not free:
            evs, cfs = E[lead][None, :], C[lead][None, :]
            batches = [(evs, cfs)]
        else:
            batches = None
        def handle(evs, cfs):
            nz = (cfs != 0)
            deg = np.where(nz.any(1), (deg_g) - np.argmax(nz[:, ::-1], axis=1), -1)
            zeros = (evs == 0).sum(1)
            ok = (deg >= deg_g - 1) & (zeros == deg)
            for row in np.nonzero(ok)[0]:
                R = [int(t) for t in np.nonzero(evs[row] == 0)[0]]
                if deg[row] == deg_g - 1:
                    R.append(q)
                out.add(tuple(sorted(R)))
            return evs.shape[0]
        if batches is not None:
            nmembers += handle(*batches[0])
            continue
        last = free[-1]
        lastE = MUL[:, E[last]]  # shape q x q : c * E_last
        lastC = MUL[:, C[last]]
        for pre in itertools.product(range(q), repeat=len(free) - 1):
            be = E[lead].copy()
            bc = C[lead].copy()
            for idx, c in zip(free[:-1], pre):
                if c:
                    be ^= MUL[c][E[idx]]
                    bc ^= MUL[c][C[idx]]
            nmembers += handle(be[None, :] ^ lastE, bc[None, :] ^ lastC)
    assert nmembers == sum(q ** (k - 1 - l) for l in range(k))
    return sorted(out), k


def in_span(F, f, R):
    n = len(f) - 1
    rows = [nu(F, x, n) for x in R]
    return rank(F, rows + [f]) == len(rows)


def witnesses_bruteforce(F, f):
    r = len(f)
    return sorted(R for R in itertools.combinations(points(F), r - 2) if in_span(F, f, R))


def d_S_exact(F, f, S):
    r = len(f)
    for kk in range(1, r + 1):
        for T in itertools.combinations(S, kk):
            if in_span(F, f, T):
                return kk, list(T)
    raise AssertionError("no representation of size <= r")


def find_rminus1_witness(F, f, S):
    """Return T subset S, |T| = r-1, f in span nu(T) (projection method), or None."""
    r = len(f)
    n = r - 1
    Sset = set(S)
    for T0 in itertools.combinations(S, r - 2):
        K = kernel(F, [nu(F, x, n) for x in T0], r)
        assert len(K) == 2
        pf = [0, 0]
        for a in range(2):
            for i in range(r):
                pf[a] ^= F.mul(K[a][i], f[i])
        if pf == [0, 0]:
            return list(T0)  # f already in span of r-2 points
        for x in sorted(Sset - set(T0)):
            vx = nu(F, x, n)
            px = [0, 0]
            for a in range(2):
                for i in range(r):
                    px[a] ^= F.mul(K[a][i], vx[i])
            if F.mul(pf[0], px[1]) == F.mul(pf[1], px[0]):
                T = sorted(T0 + (x,))
                assert in_span(F, f, T)
                return T
    return None


def masks(F, fam):
    return [sum(1 << x for x in R) for R in fam]


def hitting_number(F, fam, smax):
    ms = masks(F, fam)
    for s in range(0, smax + 1):
        for A in itertools.combinations(points(F), s):
            am = sum(1 << x for x in A)
            if all(m & am for m in ms):
                return s, list(A)
    return None, None


def greedy_packing(fam):
    used, pack = 0, []
    for R in fam:
        m = sum(1 << x for x in R)
        if not (m & used):
            used |= m
            pack.append(list(R))
    return pack


def sha_list(fam):
    return hashlib.sha256(json.dumps(fam, separators=(",", ":")).encode()).hexdigest()


# ---------------------------------------------------------------- thresholds
def isqrt_floor_2sqrt(x):
    return math.isqrt(4 * x)  # floor(2 sqrt x)


def Q_star(r, s):
    return 6 * (r + s) - 16 + isqrt_floor_2sqrt(6 * (r + s) - 18)


def Q_two(r, s):
    return 6 * (r + s) - 22 + isqrt_floor_2sqrt(6 * (r + s) - 24)


def s_threshold(q, r):
    """Largest s with q >= Q_two(r,s) and r <= q+1-s, or -1."""
    best = -1
    for s in range(0, q + 2):
        if Q_two(r, s) <= q and r <= q + 1 - s:
            best = s
    return best


def SR_range(q, r, s):
    return 2 <= r <= (q + 1 - s) - (q - 1) // 2


# ---------------------------------------------------------------- main
def run():
    cert = {"schema": SCHEMA, "conventions": __doc__.split("Usage:")[0].strip().splitlines()[2:6]}
    # threshold arithmetic
    thr = []
    for r in (6, 7):
        for s in range(0, 2001):
            assert Q_two(r, s) > 4 * s and Q_star(r, s) > 4 * s
            assert Q_two(r, s) <= Q_star(r, s)
            for q in (Q_two(r, s), Q_two(r, s) + 1):
                assert SR_range(q, r, s)
    for m in (3, 4, 5, 6, 7):
        q = 1 << m
        thr.append({"q": q, "s_thr_r6": s_threshold(q, 6), "s_thr_r7": s_threshold(q, 7)})
    cert["threshold_arithmetic"] = {
        "checked": "for r in {6,7}, 0<=s<=2000: Q2(r,s) > 4s, Q*(r,s) > 4s, Q2<=Q*, and SR range at q in {Q2, Q2+1}",
        "Q2": "6(r+s)-22+floor(2 sqrt(6(r+s)-24))  (characteristic-two threshold of thm:main)",
        "per_q_s_threshold": thr,
    }
    cases = []
    for m in (3, 4, 5, 6, 7):
        F = GF(m)
        q = F.q
        gens = generators(F)
        for r in (6, 7):
            n = r - 1
            if r > q + 1:
                continue
            mats = [dp_matrix(F, g, n) for g in gens]
            check_equivariance(F, n, mats, gens)
            car = carrier(F, r)
            orb = orbit(F, mats, e(n, 3))
            nrc = {normalize(F, nu(F, x, n)) for x in points(F)}
            case = {
                "m": m, "q": q, "r": r,
                "carrier_size": len(car),
                "orbit_e3_size": len(orb),
                "orbit_e3_equals_carrier": sorted(orb) == car,
                "carrier_meets_NRC": any(c in nrc for c in car),
                "carrier_min_second_catalecticant_rank": min(catalecticant_rank(F, list(c), 3) for c in car),
                "s_thr": s_threshold(q, r),
            }
            assert case["orbit_e3_equals_carrier"]
            assert not case["carrier_meets_NRC"]
            assert case["carrier_min_second_catalecticant_rank"] == 3
            fams = {}
            for c in car:
                fam, k = witnesses_hankel(F, list(c))
                assert k == r - 3
                for R in fam:
                    assert in_span(F, list(c), R), "Hankel witness fails rank check"
                fams[c] = fam
            e3 = normalize(F, e(n, 3))
            case["dim_W_e3"] = r - 3
            case["witness_count_per_carrier_point"] = sorted({len(v) for v in fams.values()})
            case["witness_family_sha256_e3"] = sha_list(fams[e3])
            if m % 2 == 1:
                assert all(len(v) == 0 for v in fams.values()), "odd m: expected split-free"
                case["split_free_full_support_all_carrier_points"] = True
            else:
                assert all(len(v) > 0 for v in fams.values())
                case["split_free_full_support_all_carrier_points"] = False
                F4 = [0, 1, F.pw(F.gen, (q - 1) // 3), F.pw(F.gen, 2 * (q - 1) // 3)]
                assert sorted(F4) == sorted(x for x in range(q) if F.pw(x, 4) == x)
                cos = sorted({tuple(sorted(c ^ a for a in F4)) for c in range(q)})
                assert len(cos) == q // 4
                cl = [tuple(sorted(C + ((q,) if r == 7 else ()))) for C in cos]
                assert all(R in set(fams[e3]) for R in cl), "audit polynomial witnesses missing"
                case["audit_coset_witnesses_present_e3"] = len(cl)
                if r == 6:
                    # all e3 witnesses are affine F4-lines c + lam F4
                    lines = set()
                    for lam in range(1, q):
                        for c in range(q):
                            lines.add(tuple(sorted(c ^ F.mul(lam, a) for a in F4)))
                    assert set(fams[e3]) == lines
                    case["e3_witnesses_are_exactly_affine_F4_lines"] = True
                pk = min(len(greedy_packing(v)) for v in fams.values())
                case["min_greedy_disjoint_witness_packing"] = pk
                # pigeonhole: any A with |A| < packing avoids some witness => d_S <= r-2
                if case["s_thr"] >= 0:
                    assert pk >= case["s_thr"] + 1
            # independent replay: brute-force subsets with rank test
            if q <= 32 and not (r == 7 and q == 32):
                reps = [e3] + [c for c in car if c != e3][:1]
                for c in reps:
                    assert witnesses_bruteforce(F, list(c)) == fams[c]
                case["bruteforce_replay_points"] = len(reps)
            # exact hitting number tau (smallest A making d_S > r-2) for q <= 16
            if m % 2 == 0 and q <= 16:
                taus = set()
                for c in car:
                    t, A = hitting_number(F, fams[c], q + 1 - r)
                    taus.add(t)
                case["exact_hitting_number_tau"] = sorted(taus, key=lambda x: (x is None, x))
                case["pigeonhole_guarantee_s_less_than"] = q // 4
            # exact d_S for q = 8: every carrier point, every A with r <= q+1-s
            if q == 8:
                dist = {}
                for s in range(0, q + 2 - r):
                    for A in itertools.combinations(points(F), s):
                        S = [x for x in points(F) if x not in A]
                        for c in car:
                            d, _ = d_S_exact(F, list(c), S)
                            key = f"s={s},SR={SR_range(q, r, s)},d={d}"
                            dist[key] = dist.get(key, 0) + 1
                case["q8_exact_dS_distribution"] = dict(sorted(dist.items()))
                if r == 6:
                    # f_a := carrier point with Borel stabilizer at a (f_inf = e3, f_a = transl(a).e2)
                    fa = {q: normalize(F, e(n, 3))}
                    for a in range(q):
                        fa[a] = normalize(F, apply(F, dp_matrix(F, (1, 0, a, 1), n), e(n, 2)))
                    assert sorted(fa.values()) == car
                    good = True
                    for s in range(0, q + 2 - r):
                        for A in itertools.combinations(points(F), s):
                            S = [x for x in points(F) if x not in A]
                            deep = {c for c in car if d_S_exact(F, list(c), S)[0] == r}
                            good &= deep == {fa[a] for a in A}
                    assert good
                    case["q8_r6_weight_r_carrier_points_are_f_a_for_a_in_A"] = True
            # exact d_S for q = 16, r = 6, all A with s <= 6 (and even-m claim check)
            if q == 16 and r == 6:
                dist = {}
                for s in range(0, 7):
                    for A in itertools.combinations(points(F), s):
                        am = sum(1 << x for x in A)
                        for c in car:
                            ok = any(not (mm & am) for mm in masks(F, fams[c]))
                            key = f"s={s},dS<=r-2:{ok}"
                            dist[key] = dist.get(key, 0) + 1
                case["q16_r6_witness_avoidance_distribution"] = dict(sorted(dist.items()))
            # odd m: d_S = r-1 upper bound witnesses (exhaustive small s, canonical A at threshold)
            if m % 2 == 1 and q >= 32:
                checked = 0
                Alist = []
                for s in range(0, 3):
                    Alist += list(itertools.combinations(points(F), s)) if q == 32 else []
                st = case["s_thr"]
                for s in sorted({max(st, 0), st + 1}):
                    Alist.append(tuple([q] + list(range(s - 1))) if s > 0 else ())
                    Alist.append(tuple(range(1, s + 1)))
                for A in Alist:
                    S = [x for x in points(F) if x not in A]
                    for c in car:
                        T = find_rminus1_witness(F, list(c), S)
                        assert T is not None and len(T) == r - 1
                        checked += 1
                case["odd_m_rminus1_witness_checks"] = checked
                case["odd_m_A_families"] = "q=32: all A with s<=2; plus canonical A={inf,0..s-2} and {1..s} at s in {s_thr, s_thr+1}"
            cases.append(case)
            print(f"done q={q} r={r}", file=sys.stderr)
    cert["cases"] = cases
    return cert


def main():
    args = sys.argv[1:]
    check = args and args[0] == "--check"
    path = args[1] if check else args[0]
    text = json.dumps(run(), indent=1, sort_keys=True) + "\n"
    if check:
        with open(path) as fh:
            old = fh.read()
        assert old == text, "certificate mismatch"
        print("CHECK OK", hashlib.sha256(text.encode()).hexdigest())
    else:
        with open(path, "w") as fh:
            fh.write(text)
        print("WROTE", path, hashlib.sha256(text.encode()).hexdigest())


if __name__ == "__main__":
    main()
