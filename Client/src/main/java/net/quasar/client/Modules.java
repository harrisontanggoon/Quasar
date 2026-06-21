package net.quasar.client;

/**
 * Simple toggle state for the (purely informational) HUD modules.
 * Nothing here affects gameplay — these only show client-side info you already
 * have access to, like FPS and your own coordinates.
 */
public final class Modules {
    public static boolean showFps = true;
    public static boolean showCoords = true;
    public static boolean showClock = false;
    public static boolean showDirection = false;

    private Modules() {}
}
