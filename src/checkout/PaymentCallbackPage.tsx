import { useSearchParams, useNavigate, Link } from "react-router";
import { CheckCircle, Clock, XCircle, ArrowRight } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";

export function PaymentCallbackPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  // MP redirects with `collection_status`, and we also check `status` as fallback
  const status =
    searchParams.get("collection_status") ??
    searchParams.get("status") ??
    "unknown";
  const paymentId = searchParams.get("payment_id") ?? undefined;
  const externalRef = searchParams.get("external_reference") ?? undefined;

  // Attempt to resolve orderId from external_reference (format: "vendorId:orderId")
  let orderId: string | undefined;
  if (externalRef) {
    const parts = externalRef.split(":");
    if (parts.length === 2 && parts[1] !== "pending") {
      orderId = parts[1];
    }
  }

  const isApproved = status === "approved";
  const isPending = status === "pending" || status === "in_process";
  const isRejected = status === "rejected" || status === "failure" || status === "cancelled";

  return (
    <div className="max-w-md mx-auto py-16 px-4 text-center">
      <Card>
        <CardHeader>
          <CardTitle className="flex flex-col items-center gap-3">
            {isApproved && (
              <>
                <CheckCircle className="size-12 text-green-500" />
                <span>¡Pago aprobado!</span>
              </>
            )}
            {isPending && (
              <>
                <Clock className="size-12 text-amber-500" />
                <span>Pago pendiente</span>
              </>
            )}
            {isRejected && (
              <>
                <XCircle className="size-12 text-red-500" />
                <span>Pago rechazado</span>
              </>
            )}
            {!isApproved && !isPending && !isRejected && (
              <>
                <Clock className="size-12 text-muted-foreground" />
                <span>Verificando pago...</span>
              </>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {isApproved && (
            <>
              <p className="text-muted-foreground">
                Tu pago fue procesado correctamente.
                {orderId
                  ? " Puedes seguir el estado de tu pedido."
                  : " El negocio recibirá la confirmación en breve."}
              </p>
              {orderId ? (
                <Button
                  onClick={() => navigate(`/order/${orderId}`)}
                  className="w-full"
                >
                  Ver mi pedido
                  <ArrowRight className="size-4" />
                </Button>
              ) : (
                <Button onClick={() => navigate("/my-orders")} className="w-full">
                  Ver mis pedidos
                  <ArrowRight className="size-4" />
                </Button>
              )}
            </>
          )}

          {isPending && (
            <>
              <p className="text-muted-foreground">
                Tu pago está siendo procesado por Mercado Pago.
                Una vez confirmado, se creará tu pedido y recibirás una notificación.
              </p>
              {paymentId && (
                <p className="text-xs text-muted-foreground">
                  ID de pago: {paymentId}
                </p>
              )}
              <Button
                variant="outline"
                onClick={() => navigate("/my-orders")}
                className="w-full"
              >
                Ver mis pedidos
              </Button>
            </>
          )}

          {isRejected && (
            <>
              <p className="text-muted-foreground">
                El pago no pudo ser procesado. Inténtalo nuevamente o elige otro
                método de pago.
              </p>
              <div className="flex flex-col gap-2">
                <Button
                  variant="default"
                  onClick={() => navigate(-1 as unknown as string)}
                  className="w-full"
                >
                  Intentar de nuevo
                </Button>
                <Link
                  to="/my-orders"
                  className="text-sm text-muted-foreground hover:underline"
                >
                  Volver a mis pedidos
                </Link>
              </div>
            </>
          )}

          {!isApproved && !isPending && !isRejected && (
            <p className="text-muted-foreground">
              Estamos verificando el estado de tu pago. Esto puede tomar unos
              minutos.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
