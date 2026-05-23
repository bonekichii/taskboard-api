import type { VercelRequest, VercelResponse } from '@vercel/node'
import { ApolloServer } from '@apollo/server'
import { startServerAndCreateNodeHandler } from '@as-integrations/aws-lambda'
import jwt from 'jsonwebtoken'
import { typeDefs } from '../graphql/schema'
import { resolvers, type GqlContext } from '../graphql/resolvers'
import type { TokenPayload } from '@taskboard/shared'

const server = new ApolloServer<GqlContext>({ typeDefs, resolvers })

// Apollo Server v4 with Vercel: use the node handler
let handler: ReturnType<typeof server.executeHTTPGraphQLRequest> | null = null

async function getHandler() {
  await server.start()
  return async (req: VercelRequest, res: VercelResponse) => {
    // Extract and verify JWT from Authorization header
    const authHeader = req.headers.authorization
    if (!authHeader?.startsWith('Bearer ')) {
      return res.status(401).json({ errors: [{ message: 'Missing authorization header' }] })
    }

    let user: TokenPayload
    try {
      user = jwt.verify(authHeader.slice(7), process.env.JWT_SECRET!) as TokenPayload
    } catch {
      return res.status(401).json({ errors: [{ message: 'Invalid or expired token' }] })
    }

    // Build the body string for Apollo
    const body = await new Promise<string>((resolve) => {
      let data = ''
      req.on('data', chunk => { data += chunk })
      req.on('end', () => resolve(data))
    })

    const httpGraphQLResponse = await server.executeHTTPGraphQLRequest({
      httpGraphQLRequest: {
        method: req.method ?? 'POST',
        headers: new Map(Object.entries(req.headers as Record<string, string>)),
        search: '',
        body,
      },
      context: async () => ({ user }),
    })

    res.status(httpGraphQLResponse.status ?? 200)
    httpGraphQLResponse.headers.forEach((value, key) => res.setHeader(key, value))

    if (httpGraphQLResponse.body.kind === 'complete') {
      return res.send(httpGraphQLResponse.body.string)
    }
  }
}

let _handler: Awaited<ReturnType<typeof getHandler>>

export default async function graphqlHandler(req: VercelRequest, res: VercelResponse) {
  if (!_handler) _handler = await getHandler()
  return _handler(req, res)
}
