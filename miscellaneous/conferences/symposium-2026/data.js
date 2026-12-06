/*
 * Everything on the retreat page comes from this file; retreat.js lays it out.
 *
 * Talks: fill in speaker, institution, title and abstract in the schedule (days → items). A talk
 * without a speaker shows as "To be announced", and once a talk has a title it also gets a card in
 * the Talks section. Abstracts may use LaTeX: $...$ or \(...\) inline, $$...$$ or \[...\] displayed
 * (in this file a backslash is written twice: '\\mathbb{R}'). An arXiv number written as
 * arXiv:2611.32752 in an abstract becomes a link. A talk's url links the speaker's name.
 * Times are 24-hour, India time (IST). An item without an end runs until the next item starts.
 * Item types: talk, discussion, meal, break, other.
 */
window.RETREAT = {
  title: 'Joint Research Symposium in Mathematics',
  shortTitle: 'Symposium 2026',
  noun: 'symposium',          // what the page calls the event: "About the symposium", "throughout the symposium"
  start: '2026-12-03',
  end: '2026-12-06',
  place: 'IIIT-Delhi, New Delhi',
  tagline: 'Four days of talks and discussion among mathematicians from IIIT-Delhi, Shiv Nadar University and IIT Delhi.',
  invitation: 'Participation is by invitation; there is no registration or application.',
  poster: 'poster.pdf',      // optional: a poster, linked at the top of the page (source: poster.tex, kept local)
  // optional: a group photo, shown in its own section after "About" (with a "Photo" link in the menu)
  photo: {
    src: 'group-photo.jpg',
    width: 1024, height: 768,
    alt: 'Group photo of the symposium participants standing in front of a glass-fronted building at IIIT-Delhi',
    caption: 'Participants of the symposium at IIIT-Delhi, 5\u00a0December 2026.',
  },

  about: [
    'The symposium brings together mathematicians working in geometry, topology and related areas from IIIT-Delhi, Shiv Nadar University and IIT Delhi for a few days of mathematics away from the usual routine of teaching and administration. The idea is simple: a small group, long talks, and plenty of time to talk to each other.',
    'Mornings are for talks. Each speaker has fifty minutes, followed by ten minutes for questions, which leaves room to explain not just the results but the ideas behind them: the examples, the pictures, the constructions that make a proof work, and the questions that are still open. In the afternoons, students give half-hour talks.',
    'The afternoons are for discussion, and a room is reserved for it throughout the symposium: going through a construction at the board, seeing how the same problem looks from different corners of mathematics, and finding questions worth working on together.',
  ],
  talkFormat: 'Each talk is 50 minutes, followed by 10 minutes for questions; student talks are half an hour.',

  institutions: [
    { name: 'IIIT-Delhi', full: 'Indraprastha Institute of Information Technology Delhi', url: 'https://www.iiitd.ac.in/', host: true },
    { name: 'SNU', full: 'Shiv Nadar University, Delhi NCR', url: 'https://snu.edu.in/' },
    { name: 'IIT Delhi', full: 'Indian Institute of Technology Delhi', url: 'https://home.iitd.ac.in/' },
  ],
  // { name: 'Full name', institution: 'SNU', url: 'https://…' }   (institution: a name from the list above)
  // shown under their institution in this order (alphabetical by surname); url is optional
  participants: [
    { name: 'Prahllad Deb', institution: 'IIIT-Delhi', url: 'https://iiitd.ac.in/prahllad' },
    { name: 'Subhankar Dhara', institution: 'IIIT-Delhi' },
    { name: 'Kajal Gahtyari', institution: 'IIIT-Delhi' },
    { name: 'Suvam Goswami', institution: 'IIIT-Delhi' },
    { name: 'Sachchidanand Prasad', institution: 'IIIT-Delhi', url: 'https://prasadsachchidanand.github.io/' },
    { name: 'Nabanita Ray', institution: 'IIIT-Delhi', url: 'https://iiitd.ac.in/nabanita' },
    { name: 'Sonali Saha', institution: 'IIIT-Delhi' },
    { name: 'Ujjal Timshina', institution: 'IIIT-Delhi' },
    { name: 'Jyoti Yadav', institution: 'IIIT-Delhi' },

    { name: 'Arkadev Ghosh', institution: 'IIT Delhi' },
    { name: 'Abhijit Jana', institution: 'IIT Delhi' },
    { name: 'Pinakinath Saha', institution: 'IIT Delhi', url: 'https://researchambit.iitd.ac.in/faculty/pinakinath' },
    { name: 'Soumyajit Sarkar', institution: 'IIT Delhi' },

    { name: 'Indranil Biswas', institution: 'SNU', url: 'https://snu.edu.in/faculty/indranil-biswas/' },
    { name: 'Pradip Kumar', institution: 'SNU', url: 'https://snu.edu.in/faculty/pradip-kumar/' },
    { name: 'Shivani Mishra', institution: 'SNU' },
    { name: 'Hariom Singh', institution: 'SNU' },
  ],

  // listed alphabetically by surname; url and email are optional
  organisers: [
    { name: 'Prahllad Deb', institution: 'IIIT-Delhi', url: 'https://iiitd.ac.in/prahllad' },
    { name: 'Sachchidanand Prasad', institution: 'IIIT-Delhi', url: 'https://prasadsachchidanand.github.io/' },
    { name: 'Nabanita Ray', institution: 'IIIT-Delhi', url: 'https://iiitd.ac.in/nabanita' },
  ],
  venue: {
    name: 'Indraprastha Institute of Information Technology Delhi (IIIT-Delhi)',
    address: 'Okhla Industrial Estate, Phase III, New Delhi 110020',
    room: 'B-105 (R&D Building)',   // room for the talks
    discussionRoom: '',   // the room reserved for open discussions
    map: 'https://www.google.com/maps/search/?api=1&query=IIIT-Delhi%2C+Okhla+Phase+III%2C+New+Delhi',
  },
  funding: 'We thank the Department of Mathematics, IIIT-Delhi, for funding the symposium.',

  days: [
    {
      date: '2026-12-03',
      summary: 'Arrival and dinner',
      items: [
        { start: '18:00', type: 'other', title: 'Arrival' },
        { start: '19:30', end: '21:00', type: 'meal', title: 'Welcome dinner' },
      ],
    },
    {
      date: '2026-12-04',
      summary: 'Talks in the morning; discussion and student talks in the afternoon',
      items: [
        { start: '08:00', end: '09:00', type: 'meal', title: 'Breakfast' },
        {
          start: '09:30', end: '10:30', type: 'talk', speaker: 'Pradip Kumar', institution: 'SNU', url: 'https://snu.edu.in/faculty/pradip-kumar/',
          title: 'From Teichmüller Theory to Higher Teichmüller Theory',
          abstract: 'Classical Teichmüller theory identifies the deformation space of marked hyperbolic structures on a closed oriented surface with a distinguished component of the $\\mathrm{PSL}(2, \\mathbb R)$-character variety. In this talk, we explore its generalization to higher-rank Lie groups through Hitchin components. Finally, we present recent results establishing that the energy functional on Teichmüller space is Morse for a dense $G_\\delta$ subset of full measure in every Hitchin component, with only finitely many critical points below any prescribed energy level for such representations. We also discuss the existence of multiple nondegenerate critical points and unstable minimal surfaces for $g \\geq 3$ and $n \\geq 4$. This is joint work with P. Deb, A. Dhochak, and S. Prasad.',
        },
        { start: '10:30', end: '10:50', type: 'break', title: 'Tea' },
        {
          start: '10:50', end: '11:50', type: 'talk', speaker: 'Pinakinath Saha', institution: 'IIT Delhi', url: 'https://researchambit.iitd.ac.in/faculty/pinakinath',
          title: 'Line bundles on regular semisimple Hessenberg varieties',
          abstract: 'Let $G$ be a connected simply-connected simple algebraic group over $\\mathbb{C}$ and let $B$ be a Borel subgroup of $G$. Let $Y$ be an irreducible regular semisimple Hessenberg variety in $G/B$. In this talk, we discuss when the natural restriction map ${\\rm Pic}(G/B)\\longrightarrow {\\rm Pic}(Y)$ of Picard groups induced by the inclusion $Y\\subseteq G/B$ is an isomorphism. This talk is based on recent joint work with Arkadev Ghosh (arXiv:2611.32752v1).',
        },
        { start: '11:50', end: '12:00', type: 'break', title: 'Break' },
        {
          start: '12:00', end: '13:00', type: 'talk', speaker: 'Arkadev Ghosh', institution: 'IIT Delhi',
          title: 'Geometric Invariant Theory of Type A Peterson varieties',
          abstract: 'In this talk, we discuss the GIT quotients of the Peterson variety \\(\\mathrm{Pet}_n\\subset \\mathrm{GL}(n,\\mathbb C)/B\\) under a one-parameter subgroup $\\lambda:\\mathbb G_m \\to T$ with respect to the linearization $\\mathcal L(\\chi)$ given by a regular dominant character $\\chi$ in the root lattice. Using the Richardson stratification, we describe the semistable and stable loci explicitly in terms of subsets of simple roots. This determines the GIT chamber decomposition and the corresponding wall-crossing morphisms. In the deep chamber, the quotient is shown to be isomorphic to the weighted projective space \\(\\mathbb P(1,2,\\ldots,n-1)\\). We obtain a complete chamber-theoretic characterization of normality and describe how normality varies with the choice of linearization. We also prove that the quotient is smooth if and only if \\(n\\le3\\), independently of the regular dominant linearization. These results describe how the singular geometry of the Peterson variety is reflected in the variation of its GIT quotients. This is a joint work with Santosha Pattanayak.',
        },
        { start: '13:00', end: '14:30', type: 'meal', title: 'Lunch' },
        { start: '14:30', end: '16:00', type: 'discussion', title: 'Discussion', note: 'In the discussion room, in small groups or at the board' },
        { start: '16:00', end: '16:30', type: 'break', title: 'Tea' },
        {
          start: '16:30', end: '17:00', type: 'talk', student: true, speaker: 'Shivani Mishra', institution: 'SNU',
          title: 'From Lie algebra homomorphisms to Lie group homomorphisms',
          abstract: 'In this talk, we will explore the relationship between Lie group homomorphisms and Lie algebra homomorphisms. We will begin with an introduction to matrix Lie groups, their associated Lie algebras, and the exponential map. We will then discuss how a Lie algebra homomorphism gives rise to a unique Lie group homomorphism, and examine the role of simple connectedness of the source Lie group in establishing this correspondence.',
        },
        {
          start: '17:00', end: '17:30', type: 'talk', student: true, speaker: 'Hariom Singh', institution: 'SNU',
          title: 'Schur’s Lemma',
          abstract: 'Schur’s Lemma is a fundamental result in representation theory that describes the relationship between irreducible representations through intertwining maps. In this talk, we introduce the necessary definitions and motivation through suitable examples, followed by the statement and proof of Schur’s Lemma. We also discuss its important corollaries and applications, highlighting its significance in understanding the structure of irreducible representations.',
        },
        { start: '17:30', end: '19:30', type: 'discussion', title: 'Discussion' },
        { start: '19:30', end: '21:00', type: 'meal', title: 'Dinner' },
      ],
    },
    {
      date: '2026-12-05',
      summary: 'Talks in the morning; student talks and discussion in the afternoon',
      items: [
        { start: '08:00', end: '09:00', type: 'meal', title: 'Breakfast' },
        {
          start: '09:30', end: '10:30', type: 'talk', speaker: 'Nabanita Ray', institution: 'IIIT-Delhi', url: 'https://iiitd.ac.in/nabanita',
          title: 'From Asymptotic Slopes of Vector Bundles to Higgs Bundles',
          abstract: 'In this talk, we discuss the notion of asymptotic s-slopes of vector bundles on a smooth projective curve and revisit results comparing the slope of a vector bundle with its asymptotic slopes. We then introduce the notion of asymptotic slopes for Higgs bundles. Finally, we propose a problem concerning the relationship between the slope of a semistable Higgs bundle and its Higgs asymptotic slope, with the aim of understanding whether an analogous characterization holds in the Higgs setting.',
        },
        { start: '10:30', end: '10:50', type: 'break', title: 'Tea' },
        {
          start: '10:50', end: '11:50', type: 'talk', speaker: 'Ujjal Timshina', institution: 'IIIT-Delhi',
          title: 'Homogeneous operator tuples in the Cowen–Douglas class over the Unit Polydisc',
          abstract: 'In this talk, we will describe a family of reproducing kernel Hilbert spaces of $\\mathbb{C}^r$ valued holomorphic functions over the open unit polydisc $\\mathbb{D}^n$ generalizing the construction of Korányi–Misra in the characterization of all irreducible $\\mathrm{M\\ddot{o}b}$-homogeneous operators in the Cowen–Douglas class of arbitrary rank over $\\mathbb{D}$. We will then show that the tuple of the adjoint of multiplication operators by the coordinate functions on each of these Hilbert spaces belongs to the Cowen–Douglas class over $\\mathbb{D}^n$. Furthermore, we\'ll describe the necessary and sufficient condition to obtain $\\mathrm{M\\ddot{o}b}^n$-homogeneous operators in the Cowen–Douglas class of arbitrary rank over $\\mathbb{D}^n$ whose associated representation is multiplicity-free. Finally, for $n = 2$, we will discuss how this construction yields all $\\mathrm{M\\ddot{o}b}^{2}$-homogeneous, irreducible tuples of operators in the Cowen–Douglas class of arbitrary rank over $\\mathbb{D}^2$, whose associated representations are multiplicity-free. Finally, we\'ll briefly introduce a large class of $\\mathrm{M\\ddot{o}b}^{2}$-homogeneous, irreducible tuples of operators in the Cowen–Douglas class of arbitrary rank over $\\mathbb{D}^2$ by dropping the multiplicity-free assumption. This is ongoing work with P. Deb.',
        },
        { start: '11:50', end: '12:00', type: 'break', title: 'Break' },
        {
          start: '12:00', end: '13:00', type: 'talk', speaker: 'Jyoti Yadav', institution: 'IIIT-Delhi',
          title: 'A discussion on the geometry of Riemannian maps',
          abstract: 'In this talk, we discuss various types of Riemannian maps, particularly Clairaut anti-invariant Riemannian maps from/to Kähler manifolds. We investigate the geometry of the fibers and leaves associated with these maps when the total or base manifold admits a Ricci soliton structure. Furthermore, we establish conditions under which the range and kernel spaces of these maps are Einstein. Finally, we investigate conditions under which a vertical potential vector field on the target manifold induces a conformal vector field on the range space.',
        },
        { start: '13:00', end: '14:30', type: 'meal', title: 'Lunch' },
        {
          start: '14:30', end: '15:00', type: 'talk', student: true, speaker: 'Suvam Goswami', institution: 'IIIT-Delhi',
          title: 'Sard’s theorem for smooth manifolds',
          abstract: 'This talk consists of a brief overview of the proof of Sard’s theorem, a simple-sounding but very powerful result in differential topology, which states that “The set of all critical values of a smooth map between smooth manifolds is a measure-zero subset of that smooth map’s codomain.” In the proof of this theorem, we will see how elegantly the general result follows from first establishing the result for smooth maps between Euclidean spaces. We shall establish this weaker result by induction on the dimensions of the domain and codomain.',
        },
        {
          start: '15:00', end: '15:30', type: 'talk', student: true, speaker: 'Kajal Gahtyari', institution: 'IIIT-Delhi',
          title: 'Tangent Space of the Grassmannian',
          abstract: 'The Grassmannian manifold $G(k,n)$ is the space of all $k$-planes through the origin in Euclidean space $\\mathbb R^{n}$. The objective of this talk is to find its tangent space for which we will be defining a suitable atlas using projection operators.',
        },
        {
          start: '15:30', end: '16:00', type: 'talk', student: true, speaker: 'Subhankar Dhara', institution: 'IIIT-Delhi',
          title: 'On base loci of universal bundles of Grassmann bundles',
          abstract: 'The study of positivity and base loci of vector bundles is an important topic in algebraic geometry. In this work, we aim to investigate the behaviour of augmented base loci of vector bundles on Grassmannian bundles. In particular, motivated by the known relationship between the augmented base loci of a vector bundle and the tautological line bundle on its associated projective bundle, we plan to explore whether analogous results hold for Grassmannian bundles. More precisely, we intend to investigate the relationship between the augmented base loci of the tautological line bundle and the universal quotient bundle on a Grassmannian bundle, and the augmented base locus of the original vector bundle on the base variety.',
        },
        { start: '16:00', end: '16:30', type: 'break', title: 'Tea' },
        { start: '16:30', end: '18:00', type: 'discussion', title: 'Discussion', note: 'In the discussion room, in small groups or at the board' },
        { start: '19:30', end: '21:00', type: 'meal', title: 'Dinner' },
      ],
    },
    {
      date: '2026-12-06',
      summary: 'Breakfast and departure',
      items: [
        { start: '08:00', end: '09:30', type: 'meal', title: 'Breakfast' },
        { start: '09:30', type: 'other', title: 'Departure' },
      ],
    },
  ],
};
