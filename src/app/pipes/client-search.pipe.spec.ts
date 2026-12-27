import { ClientsSearchPipe } from './client-search.pipe';

describe('ClientsSearchPipe', () => {
  let pipe: ClientsSearchPipe;

  beforeEach(() => {
    pipe = new ClientsSearchPipe();
  });

  it('matches principal values in k shorthand', () => {
    const clients = [{ data: { name: 'Alpha', data: [{ principal: 50000 }] } }];

    expect(pipe.transform(clients, '50k')).toEqual(clients);
  });

  it('matches principal values in l shorthand', () => {
    const clients = [{ data: { name: 'Beta', data: [{ principal: 100000 }] } }];

    expect(pipe.transform(clients, '1L')).toEqual(clients);
  });

  it('supports greater-than searches for principal', () => {
    const matchingClient = {
      data: { name: 'Gamma', data: [{ principal: 150000 }] },
    };
    const nonMatchingClient = {
      data: { name: 'Delta', data: [{ principal: 90000 }] },
    };

    expect(pipe.transform([matchingClient, nonMatchingClient], '>1L')).toEqual([
      matchingClient,
    ]);
  });

  it('supports less-than searches for principal', () => {
    const matchingClient = {
      data: { name: 'Epsilon', data: [{ principal: 90000 }] },
    };
    const nonMatchingClient = {
      data: { name: 'Zeta', data: [{ principal: 150000 }] },
    };

    expect(pipe.transform([matchingClient, nonMatchingClient], '<1L')).toEqual([
      matchingClient,
    ]);
  });

  it('supports approximate range searches with ~', () => {
    const matchingClient = {
      data: { name: 'Theta', data: [{ principal: 50000 }] },
    };
    const nearMatchClient = {
      data: { name: 'Iota', data: [{ principal: 45000 }] },
    };
    const nonMatchingClient = {
      data: { name: 'Kappa', data: [{ principal: 70000 }] },
    };

    expect(pipe.transform([matchingClient, nearMatchClient, nonMatchingClient], '~50k')).toEqual([
      matchingClient,
      nearMatchClient,
    ]);
  });

  it('does not match interest rates when searching with lakh shorthand', () => {
    const clientWithTwoPercent = {
      data: { name: 'Lambda', data: [{ principal: 50000, interest: 2 }] },
    };
    const clientWithTwoLakhs = {
      data: { name: 'Mu', data: [{ principal: 200000, interest: 1.5 }] },
    };

    expect(
      pipe.transform([clientWithTwoPercent, clientWithTwoLakhs], '2L'),
    ).toEqual([clientWithTwoLakhs]);
  });
});
